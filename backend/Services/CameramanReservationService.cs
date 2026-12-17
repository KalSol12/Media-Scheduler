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
        var assignments = await ActiveAssignmentsForRangeAsync(dayStartUtc, dayEndUtc);
        // Every program / other reservation that occupies a location on this
        // day, so each reservation's optional location can be flagged when the
        // window overlaps something already booked.
        var locationUsage = await LocationUsageForDayAsync(dayStartUtc, dayEndUtc);

        return reservations
            .Select(r =>
            {
                var dto = ToDto(r);
                var employeeId = r.EmployeeRoleAssignment?.EmployeeId ?? 0;
                // A cameraman counts as assigned only when a program actually
                // overlaps this reservation's own window; being on a program at
                // another time of the day leaves the reservation available.
                var match = assignments.FirstOrDefault(a =>
                    a.EmployeeId == employeeId
                    && a.StartTime < r.EndTime
                    && a.EndTime > r.StartTime);
                if (match != null)
                {
                    dto.IsAssigned = true;
                    dto.AssignedScheduleEntryId = match.EntryId;
                    dto.AssignedProgramTitle = match.ProgramTitle;
                }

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

        var assignments = await ActiveAssignmentsForRangeAsync(startUtc, endUtc);

        return reservations
            .Select(r =>
            {
                var dto = ToDto(r);
                var employeeId = r.EmployeeRoleAssignment?.EmployeeId ?? 0;
                var match = assignments.FirstOrDefault(a =>
                    a.EmployeeId == employeeId
                    && a.StartTime < r.EndTime
                    && a.EndTime > r.StartTime);
                if (match != null)
                {
                    dto.IsAssigned = true;
                    dto.AssignedScheduleEntryId = match.EntryId;
                    dto.AssignedProgramTitle = match.ProgramTitle;
                }
                return dto;
            })
            .ToList();
    }

    /// <summary>
    /// Directly attaches reserved cameraman(s) to a program entry. The
    /// assignment is deliberately unchecked: the reservation's standby window
    /// and whether the cameraman is already assigned at that time are both
    /// ignored (only an already-present personnel row is skipped). Returns
    /// false when the target entry does not exist.
    /// </summary>
    public async Task<bool> AssignToScheduleEntryAsync(
        int scheduleEntryId, IEnumerable<int> roleAssignmentIds)
    {
        var entry = await _context.DailyScheduleEntries
            .Include(e => e.Personnel)
            .FirstOrDefaultAsync(e => e.Id == scheduleEntryId);
        if (entry == null) return false;

        foreach (var raId in roleAssignmentIds.Distinct())
        {
            if (entry.Personnel.Any(p => p.EmployeeRoleAssignmentId == raId))
                continue;
            entry.Personnel.Add(new DailyScheduleEntryPersonnel
            {
                EmployeeRoleAssignmentId = raId
            });
        }

        await _context.SaveChangesAsync();
        return true;
    }

    /// <summary>
    /// Sets the single program a reserved cameraman is attached to. The employee
    /// is first detached from the program the day view currently derives as
    /// their assignment (a program overlapping the reservation's window — the
    /// same rule used to render "Assigned to ..."), then attached to the new
    /// target — so editing a reservation reliably moves or clears the program
    /// link. A null target clears the assignment. Returns false when the target
    /// entry does not exist.
    /// </summary>
    public async Task<bool> SetReservationProgramAsync(
        int employeeRoleAssignmentId, int? scheduleEntryId,
        DateTime windowStartUtc, DateTime windowEndUtc)
    {
        if (scheduleEntryId != null
            && !await _context.DailyScheduleEntries
                .AnyAsync(e => e.Id == scheduleEntryId.Value))
            return false;

        var employeeId = await _context.EmployeeRoleAssignments
            .Where(ra => ra.Id == employeeRoleAssignmentId)
            .Select(ra => (int?)ra.EmployeeId)
            .FirstOrDefaultAsync();
        if (employeeId == null) return true;

        var assignments = await ActiveAssignmentsForRangeAsync(
            windowStartUtc, windowEndUtc);
        var currentEntryId = assignments
            .FirstOrDefault(a => a.EmployeeId == employeeId.Value)
            ?.EntryId;

        // Detach from the previously-linked program when the target moved.
        if (currentEntryId != null && currentEntryId != scheduleEntryId)
        {
            var oldRow = await _context.DailyScheduleEntryPersonnel
                .FirstOrDefaultAsync(p =>
                    p.DailyScheduleEntryId == currentEntryId.Value
                    && p.EmployeeRoleAssignmentId == employeeRoleAssignmentId);
            if (oldRow != null)
                _context.DailyScheduleEntryPersonnel.Remove(oldRow);
        }

        // Attach to the new target, unless already present.
        if (scheduleEntryId != null)
        {
            var already = await _context.DailyScheduleEntryPersonnel.AnyAsync(p =>
                p.DailyScheduleEntryId == scheduleEntryId.Value
                && p.EmployeeRoleAssignmentId == employeeRoleAssignmentId);
            if (!already)
                _context.DailyScheduleEntryPersonnel.Add(new DailyScheduleEntryPersonnel
                {
                    DailyScheduleEntryId = scheduleEntryId.Value,
                    EmployeeRoleAssignmentId = employeeRoleAssignmentId
                });
        }

        await _context.SaveChangesAsync();
        return true;
    }

    private sealed record RangeAssignment(
        int EmployeeId, int EntryId, DateTime StartTime, DateTime EndTime,
        string? ProgramTitle);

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

    // Pending/Approved personnel assignments overlapping a UTC window, used to
    // tell which reserved cameramen are already working a program.
    private async Task<List<RangeAssignment>> ActiveAssignmentsForRangeAsync(
        DateTime startUtc, DateTime endUtc)
    {
        var relevantStatuses = new[]
        {
            ScheduleStatus.Pending, ScheduleStatus.Approved
        };

        var rows = await (
            from sp in _context.DailyScheduleEntryPersonnel
            join ra in _context.EmployeeRoleAssignments
                on sp.EmployeeRoleAssignmentId equals ra.Id
            join s in _context.DailyScheduleEntries
                on sp.DailyScheduleEntryId equals s.Id
            join p in _context.MediaPrograms
                on s.ProgramId equals (int?)p.Id into programs
            from p in programs.DefaultIfEmpty()
            where relevantStatuses.Contains(s.Status)
                && s.StartTime < endUtc
                && s.EndTime > startUtc
            select new
            {
                ra.EmployeeId,
                s.Id,
                s.StartTime,
                s.EndTime,
                ProgramTitle = p != null ? p.Title : null
            }).ToListAsync();

        return rows
            .Select(x => new RangeAssignment(
                x.EmployeeId, x.Id, x.StartTime, x.EndTime, x.ProgramTitle))
            .ToList();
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
            CancelReason = r.CancelReason
        };
    }
}
