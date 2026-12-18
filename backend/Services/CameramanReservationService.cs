using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace MediaScheduler.Api.Services;

/// <summary>
/// Read-side logic for daily cameraman reservations: listing a day's reserved
/// cameramen and finding which of them are still free for a program. Reuses
/// <see cref="ConflictDetectionService"/> for the "already assigned" check so
/// reservation availability follows exactly the same rules as personnel
/// assignment.
/// </summary>
public class CameramanReservationService
{
    private readonly ApplicationDbContext _context;
    private readonly ConflictDetectionService _conflictDetection;

    public CameramanReservationService(
        ApplicationDbContext context,
        ConflictDetectionService conflictDetection)
    {
        _context = context;
        _conflictDetection = conflictDetection;
    }

    private static string DateLabel(int ecYear, int ecMonth, int ecDay)
        => $"{ecDay:D2}/{ecMonth:D2}/{ecYear}";

    /// <summary>
    /// All reservations for one Ethiopian calendar day. Cancelled reservations
    /// are excluded by default (they are kept in the database for history).
    /// </summary>
    public async Task<List<CameramanReservationDto>> GetDayReservationsAsync(
        int ecYear, int ecMonth, int ecDay, bool includeCancelled = false,
        int? restrictToEmployeeId = null)
    {
        var query = _context.CameramanReservations
            .Include(r => r.EmployeeRoleAssignment)
            .ThenInclude(ra => ra!.Employee)
            .Include(r => r.Location)
            .Include(r => r.ScheduleEntry)
            .ThenInclude(e => e!.Program)
            .Where(r => r.EcYear == ecYear
                && r.EcMonth == ecMonth
                && r.EcDay == ecDay);

        if (!includeCancelled)
            query = query.Where(r => r.Status == ReservationStatus.Active);

        // Cameramen only see their own reservations; admins pass null.
        if (restrictToEmployeeId != null)
            query = query.Where(r => r.EmployeeRoleAssignment != null
                && r.EmployeeRoleAssignment.EmployeeId
                    == restrictToEmployeeId.Value);

        var reservations = await query
            .OrderBy(r => r.EmployeeRoleAssignment!.Employee!.FullName)
            .ToListAsync();

        var (dayStartUtc, dayEndUtc) = EthiopianCalendar.DayRangeUtc(
            ecYear, ecMonth, ecDay);
        // Every program / other reservation that occupies a location on this
        // day, so each reservation's optional location can be flagged when the
        // window overlaps something already booked.
        var locationUsage = await LocationUsageForDayAsync(dayStartUtc, dayEndUtc);

        return reservations
            .Select(r =>
            {
                var dto = ToDto(r);

                if (r.LocationId != null)
                {
                    var overlapping = locationUsage
                        .Where(u => u.LocationId == r.LocationId.Value
                            && u.ReservationId != r.Id
                            && u.Start < r.EndTime
                            && u.End > r.StartTime)
                        .Select(u => u.Label)
                        .Distinct()
                        .ToList();
                    if (overlapping.Count > 0)
                    {
                        dto.LocationOverlap = true;
                        dto.LocationOverlapDetail = string.Join(", ", overlapping);
                    }
                }

                return dto;
            })
            .ToList();
    }

    /// <summary>
    /// Reserved cameramen for the EC day of <paramref name="startTime"/> who are
    /// not already assigned to an overlapping Pending/Approved program.
    /// </summary>
    public async Task<List<CameramanReservationDto>> GetAvailableReservedCameramenAsync(
        DateTime startTime, DateTime endTime, int? excludeEntryId = null,
        int? restrictToEmployeeId = null)
    {
        var (ecYear, ecMonth, ecDay) =
            EthiopianCalendar.ToEthiopic(startTime.AddHours(3));

        var query = _context.CameramanReservations
            .Include(r => r.EmployeeRoleAssignment)
            .ThenInclude(ra => ra!.Employee)
            .Include(r => r.Location)
            .Include(r => r.ScheduleEntry)
            .ThenInclude(e => e!.Program)
            .Where(r => r.Status == ReservationStatus.Active
                && r.EcYear == ecYear
                && r.EcMonth == ecMonth
                && r.EcDay == ecDay);

        if (restrictToEmployeeId != null)
            query = query.Where(r => r.EmployeeRoleAssignment != null
                && r.EmployeeRoleAssignment.EmployeeId
                    == restrictToEmployeeId.Value);

        var reservations = await query
            .OrderBy(r => r.EmployeeRoleAssignment!.Employee!.FullName)
            .ToListAsync();

        var available = new List<CameramanReservationDto>();
        foreach (var reservation in reservations)
        {
            var employeeId = reservation.EmployeeRoleAssignment?.EmployeeId;
            if (employeeId == null) continue;

            var free = await _conflictDetection.IsEmployeeAvailableAsync(
                employeeId.Value, startTime, endTime, excludeEntryId);
            if (free)
                available.Add(ToDto(reservation));
        }
        return available;
    }

    /// <summary>
    /// Active reservations overlapping a UTC window, each flagged Assigned when
    /// the cameraman already holds an overlapping Pending/Approved program.
    /// Used by the calendar to render every visible day in one request.
    /// </summary>
    public async Task<List<CameramanReservationDto>> GetRangeReservationsAsync(
        DateTime startUtc, DateTime endUtc, int? restrictToEmployeeId = null)
    {
        var query = _context.CameramanReservations
            .Include(r => r.EmployeeRoleAssignment)
            .ThenInclude(ra => ra!.Employee)
            .Include(r => r.Location)
            .Include(r => r.ScheduleEntry)
            .ThenInclude(e => e!.Program)
            .Where(r => r.Status == ReservationStatus.Active
                && r.StartTime < endUtc
                && r.EndTime > startUtc);

        if (restrictToEmployeeId != null)
            query = query.Where(r => r.EmployeeRoleAssignment != null
                && r.EmployeeRoleAssignment.EmployeeId
                    == restrictToEmployeeId.Value);

        var reservations = await query
            .OrderBy(r => r.StartTime)
            .ThenBy(r => r.EmployeeRoleAssignment!.Employee!.FullName)
            .ToListAsync();

        return reservations.Select(ToDto).ToList();
    }

    private sealed record LocationUse(
        int LocationId, DateTime Start, DateTime End, string Label,
        int? ReservationId);

    // Everything that occupies a location in a UTC window: Pending/Approved
    // programs (reserves excluded) and other active reservations. Used purely
    // to flag a reservation whose optional location is already booked — it is
    // never used to block a save.
    private async Task<List<LocationUse>> LocationUsageForDayAsync(
        DateTime dayStartUtc, DateTime dayEndUtc)
    {
        var relevantStatuses = new[]
        {
            ScheduleStatus.Pending, ScheduleStatus.Approved
        };

        var programRows = await (
            from s in _context.DailyScheduleEntries
            join p in _context.MediaPrograms
                on s.ProgramId equals (int?)p.Id into programs
            from p in programs.DefaultIfEmpty()
            where !s.IsReserve
                && relevantStatuses.Contains(s.Status)
                && s.StartTime < dayEndUtc
                && s.EndTime > dayStartUtc
            select new
            {
                s.LocationId,
                s.Id,
                s.StartTime,
                s.EndTime,
                ProgramTitle = p != null ? p.Title : null
            }).ToListAsync();

        var reservationRows = await _context.CameramanReservations
            .Where(r => r.Status == ReservationStatus.Active
                && r.LocationId != null
                && r.StartTime < dayEndUtc
                && r.EndTime > dayStartUtc)
            .Select(r => new
            {
                r.Id,
                LocationId = r.LocationId!.Value,
                r.StartTime,
                r.EndTime
            })
            .ToListAsync();

        var uses = new List<LocationUse>();
        uses.AddRange(programRows.Select(p => new LocationUse(
            p.LocationId, p.StartTime, p.EndTime,
            p.ProgramTitle ?? $"#{p.Id}", null)));
        uses.AddRange(reservationRows.Select(r => new LocationUse(
            r.LocationId, r.StartTime, r.EndTime,
            "another standby reservation", r.Id)));
        return uses;
    }

    private static CameramanReservationDto ToDto(CameramanReservation r)
    {
        var (dayStart, dayEnd) = EthiopianCalendar.DayRangeUtc(
            r.EcYear, r.EcMonth, r.EcDay);

        return new()
        {
            Id = r.Id,
            EmployeeRoleAssignmentId = r.EmployeeRoleAssignmentId,
            EmployeeId = r.EmployeeRoleAssignment?.EmployeeId ?? 0,
            EmployeeName = r.EmployeeRoleAssignment?.Employee?.FullName,
            EmployeeCode = r.EmployeeRoleAssignment?.Employee?.EmployeeCode,
            EcYear = r.EcYear,
            EcMonth = r.EcMonth,
            EcDay = r.EcDay,
            EthiopianDate = DateLabel(r.EcYear, r.EcMonth, r.EcDay),
            LocationId = r.LocationId,
            LocationName = r.Location?.LocationName,
            StartTime = r.StartTime,
            EndTime = r.EndTime,
            // A reservation with no explicit window covers the whole EC day.
            IsWholeDay = r.StartTime == dayStart && r.EndTime == dayEnd,
            Status = r.Status,
            Notes = r.Notes,
            CreatedBy = r.CreatedBy,
            CreatedAt = r.CreatedAt,
            CancelledBy = r.CancelledBy,
            CancelledAt = r.CancelledAt,
            CancelReason = r.CancelReason,
            // The reservation's own optional program link — stored here and
            // never written to the actual schedule. "Assigned" just means a
            // program has been planned for the reserved cameraman.
            IsAssigned = r.ScheduleEntryId != null,
            AssignedScheduleEntryId = r.ScheduleEntryId,
            AssignedProgramTitle = r.ScheduleEntry?.Program?.Title
        };
    }
}
