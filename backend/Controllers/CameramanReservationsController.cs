using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using System.Security.Claims;

namespace MediaScheduler.Api.Controllers;

/// <summary>
/// Daily cameraman reservations. An administrator reserves one or more
/// cameramen for a whole Ethiopian calendar day; those reservations are shown
/// in the daily schedule and can later be assigned to programs (including
/// emergency replacements). Reservations are independent of program schedules
/// and are never deleted on assignment — cancelling only flips their status so
/// the history is preserved.
///
/// Authorization reuses the existing employee role architecture: only
/// administrators can create, edit, or cancel; an employee with an active
/// Cameraman role assignment can read only their own reservations; an employee
/// with an active Reporter role assignment can view reservations read-only;
/// all other employees cannot see reservation information at all.
/// </summary>
[ApiController]
[Route("api/cameramanreservations")]
[Authorize]
public class CameramanReservationsController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly CameramanReservationService _reservations;
    private readonly UserManager<ApplicationUser> _userManager;

    public CameramanReservationsController(
        ApplicationDbContext context,
        CameramanReservationService reservations,
        UserManager<ApplicationUser> userManager)
    {
        _context = context;
        _reservations = reservations;
        _userManager = userManager;
    }

    private string Actor => User.Identity?.Name ?? "System";

    private string? CurrentUserId =>
        User.FindFirstValue(ClaimTypes.NameIdentifier);

    private bool IsAdmin => User.IsInRole("Admin");

    // Resolves how far the current caller may read reservations (admin and
    // reporter = all, cameraman = own only, anyone else = nothing).
    private async Task<CameramanReservationVisibility> ResolveVisibilityAsync()
    {
        if (IsAdmin) return CameramanReservationVisibility.All;

        var userId = CurrentUserId;
        var employeeId = userId == null
            ? null
            : (await _userManager.FindByIdAsync(userId))?.EmployeeId;

        return await CameramanReservationVisibilityPolicy.ResolveAsync(
            _context, employeeId, IsAdmin);
    }

    private static bool IsValidEcDate(int year, int month, int day)
        => month >= 1 && month <= 13
            && day >= 1
            && day <= EthiopianCalendar.DaysInMonth(year, month);

    // PostgreSQL 'timestamp with time zone' requires Kind=Utc.
    private static DateTime AsUtc(DateTime value)
        => value.Kind == DateTimeKind.Utc
            ? value
            : DateTime.SpecifyKind(value, DateTimeKind.Utc);

    private void LogAudit(int reservationId, string action, string? details = null)
        => _context.AuditLogs.Add(new AuditLog
        {
            EntityType = "CameramanReservation",
            EntityId = reservationId,
            Action = action,
            PerformedBy = Actor,
            Details = details,
            PerformedAt = DateTime.UtcNow
        });

    // GET: api/cameramanreservations/date/2019/4/1
    // Active reservations for one EC day, each flagged Available or Assigned.
    [HttpGet("date/{year}/{month}/{day}")]
    public async Task<ActionResult<IEnumerable<CameramanReservationDto>>> GetByDate(
        int year, int month, int day)
    {
        if (!IsValidEcDate(year, month, day))
            return BadRequest(new { message = "Invalid Ethiopian date" });

        var visibility = await ResolveVisibilityAsync();
        if (!visibility.CanView)
            return Ok(Array.Empty<CameramanReservationDto>());

        var reservations = await _reservations.GetDayReservationsAsync(
            year, month, day,
            restrictToEmployeeId: visibility.RestrictToEmployeeId);
        return Ok(reservations);
    }

    // GET: api/cameramanreservations/available?startTime=...&endTime=...&excludeScheduleId=5
    // Reserved cameramen for the day of startTime who are not already assigned
    // to an overlapping program — the selectable options for a schedule.
    [HttpGet("available")]
    public async Task<ActionResult<IEnumerable<CameramanReservationDto>>> GetAvailable(
        [FromQuery] DateTime startTime,
        [FromQuery] DateTime endTime,
        [FromQuery] int? excludeScheduleId)
    {
        if (startTime >= endTime)
            return BadRequest(new { message = "Invalid time range" });

        var visibility = await ResolveVisibilityAsync();
        if (!visibility.CanView)
            return Ok(Array.Empty<CameramanReservationDto>());

        var reservations = await _reservations.GetAvailableReservedCameramenAsync(
            startTime, endTime, excludeScheduleId,
            restrictToEmployeeId: visibility.RestrictToEmployeeId);
        return Ok(reservations);
    }

    // GET: api/cameramanreservations/range?startTime=...&endTime=...
    // Active reservations overlapping a UTC window — the calendar fetches the
    // whole visible week/month in one call.
    [HttpGet("range")]
    public async Task<ActionResult<IEnumerable<CameramanReservationDto>>> GetRange(
        [FromQuery] DateTime startTime,
        [FromQuery] DateTime endTime)
    {
        if (startTime >= endTime)
            return BadRequest(new { message = "Invalid time range" });

        var visibility = await ResolveVisibilityAsync();
        if (!visibility.CanView)
            return Ok(Array.Empty<CameramanReservationDto>());

        var reservations = await _reservations.GetRangeReservationsAsync(
            startTime, endTime,
            restrictToEmployeeId: visibility.RestrictToEmployeeId);
        return Ok(reservations);
    }

    // POST: api/cameramanreservations
    // Reserve one or more cameramen for a whole EC day (admin only).
    [HttpPost]
    public async Task<ActionResult<IEnumerable<CameramanReservationDto>>> Create(
        CreateCameramanReservationRequest request)
    {
        if (!IsAdmin) return Forbid();

        if (!IsValidEcDate(request.EcYear, request.EcMonth, request.EcDay))
            return BadRequest(new { message = "Invalid Ethiopian date" });

        var roleAssignmentIds = request.EmployeeRoleAssignmentIds
            .Distinct()
            .ToList();
        if (roleAssignmentIds.Count == 0)
            return BadRequest(new { message = "Select at least one cameraman" });

        var roleAssignments = await _context.EmployeeRoleAssignments
            .Include(r => r.Employee)
            .Where(r => roleAssignmentIds.Contains(r.Id))
            .ToListAsync();

        var errors = new List<string>();
        foreach (var raId in roleAssignmentIds)
        {
            var ra = roleAssignments.FirstOrDefault(r => r.Id == raId);
            if (ra == null)
            {
                errors.Add($"Invalid role assignment #{raId}");
                continue;
            }
            if (ra.Role != PersonnelRole.Cameraman)
                errors.Add($"{ra.Employee?.FullName ?? $"#{raId}"} is not a cameraman");
            else if (!ra.IsActive)
                errors.Add($"The cameraman role assignment is deactivated");
            else if (ra.Employee == null || !ra.Employee.IsActive)
                errors.Add("This employee is inactive");
        }
        if (errors.Count > 0)
            return BadRequest(new { errors = new { conflicts = errors } });

        // Duplicate guard: one active reservation per cameraman per EC day.
        var alreadyReserved = await _context.CameramanReservations
            .Where(r => r.Status == ReservationStatus.Active
                && r.EcYear == request.EcYear
                && r.EcMonth == request.EcMonth
                && r.EcDay == request.EcDay
                && roleAssignmentIds.Contains(r.EmployeeRoleAssignmentId))
            .Select(r => r.EmployeeRoleAssignmentId)
            .ToListAsync();
        if (alreadyReserved.Count > 0)
        {
            var names = roleAssignments
                .Where(r => alreadyReserved.Contains(r.Id))
                .Select(r => r.Employee?.FullName ?? $"#{r.Id}");
            return Conflict(new
            {
                message = $"Already reserved for this day: {string.Join(", ", names)}"
            });
        }

        // The optional program assignment is a direct, unchecked link, so the
        // only thing validated up front is that the target entry exists.
        if (request.ScheduleEntryId != null
            && !await _context.DailyScheduleEntries
                .AnyAsync(e => e.Id == request.ScheduleEntryId.Value))
            return BadRequest(new { message = "The selected program was not found" });

        // Optional location: only its existence is validated. A location that is
        // already booked is allowed — the overlap is reported but never blocks.
        if (request.LocationId != null
            && !await _context.Locations.AnyAsync(l => l.Id == request.LocationId.Value))
            return BadRequest(new { message = "The selected location was not found" });

        // The standby window is optional. When supplied it is recorded as-is —
        // no conflict check and no restriction — otherwise the reservation
        // covers the whole EC day.
        var (dayStartUtc, dayEndUtc) = EthiopianCalendar.DayRangeUtc(
            request.EcYear, request.EcMonth, request.EcDay);
        var startUtc = request.StartTime != null
            ? AsUtc(request.StartTime.Value) : dayStartUtc;
        var endUtc = request.EndTime != null
            ? AsUtc(request.EndTime.Value) : dayEndUtc;

        var created = new List<CameramanReservation>();
        foreach (var raId in roleAssignmentIds)
        {
            created.Add(new CameramanReservation
            {
                EmployeeRoleAssignmentId = raId,
                EcYear = request.EcYear,
                EcMonth = request.EcMonth,
                EcDay = request.EcDay,
                LocationId = request.LocationId,
                StartTime = startUtc,
                EndTime = endUtc,
                Status = ReservationStatus.Active,
                Notes = request.Notes,
                CreatedBy = Actor,
                CreatedAt = DateTime.UtcNow
            });
        }

        _context.CameramanReservations.AddRange(created);
        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Concurrent duplicate request lost the unique-index race.
            return Conflict(new
            {
                message = "One or more cameramen were just reserved by another request"
            });
        }

        foreach (var reservation in created)
            LogAudit(reservation.Id, "Reserved",
                $"EC {request.EcDay:D2}/{request.EcMonth:D2}/{request.EcYear}");
        await _context.SaveChangesAsync();

        // Optional program assignment, recorded as-is: no time or assignment
        // check is performed.
        if (request.ScheduleEntryId != null)
        {
            await _reservations.AssignToScheduleEntryAsync(
                request.ScheduleEntryId.Value, roleAssignmentIds);
            foreach (var reservation in created)
                LogAudit(reservation.Id, "AssignedToSchedule",
                    $"Assigned to program #{request.ScheduleEntryId.Value}");
            await _context.SaveChangesAsync();
        }

        var result = await _reservations.GetDayReservationsAsync(
            request.EcYear, request.EcMonth, request.EcDay);
        return Ok(result);
    }

    // PUT: api/cameramanreservations/5
    // Edits a reservation — move it to another cameraman and/or another EC day,
    // or change its notes (admin only). The reserved cameraman is re-validated
    // against the Cameraman role so only cameramen can ever be reserved.
    [HttpPut("{id}")]
    public async Task<ActionResult<IEnumerable<CameramanReservationDto>>> Update(
        int id, UpdateCameramanReservationRequest request)
    {
        if (!IsAdmin) return Forbid();

        if (!IsValidEcDate(request.EcYear, request.EcMonth, request.EcDay))
            return BadRequest(new { message = "Invalid Ethiopian date" });

        var reservation = await _context.CameramanReservations
            .FirstOrDefaultAsync(r => r.Id == id);
        if (reservation == null) return NotFound();
        if (reservation.Status == ReservationStatus.Cancelled)
            return BadRequest(new
            {
                message = "A cancelled reservation cannot be edited"
            });

        var roleAssignment = await _context.EmployeeRoleAssignments
            .Include(r => r.Employee)
            .FirstOrDefaultAsync(r => r.Id == request.EmployeeRoleAssignmentId);

        var errors = new List<string>();
        if (roleAssignment == null)
            errors.Add($"Invalid role assignment #{request.EmployeeRoleAssignmentId}");
        else if (roleAssignment.Role != PersonnelRole.Cameraman)
            errors.Add($"{roleAssignment.Employee?.FullName ?? $"#{roleAssignment.Id}"} is not a cameraman");
        else if (!roleAssignment.IsActive)
            errors.Add("The cameraman role assignment is deactivated");
        else if (roleAssignment.Employee == null || !roleAssignment.Employee.IsActive)
            errors.Add("This employee is inactive");
        if (errors.Count > 0)
            return BadRequest(new { errors = new { conflicts = errors } });

        // Duplicate guard: no other active reservation for the same cameraman/day.
        var duplicate = await _context.CameramanReservations.AnyAsync(r =>
            r.Id != id
            && r.Status == ReservationStatus.Active
            && r.EcYear == request.EcYear
            && r.EcMonth == request.EcMonth
            && r.EcDay == request.EcDay
            && r.EmployeeRoleAssignmentId == request.EmployeeRoleAssignmentId);
        if (duplicate)
            return Conflict(new
            {
                message = "This cameraman is already reserved for that day"
            });

        // Optional program assignment: a direct, unchecked link — only the
        // existence of the target entry is validated.
        if (request.ScheduleEntryId != null
            && !await _context.DailyScheduleEntries
                .AnyAsync(e => e.Id == request.ScheduleEntryId.Value))
            return BadRequest(new { message = "The selected program was not found" });

        // Optional location: only its existence is validated; a booked location
        // is allowed (the overlap is reported, never enforced).
        if (request.LocationId != null
            && !await _context.Locations.AnyAsync(l => l.Id == request.LocationId.Value))
            return BadRequest(new { message = "The selected location was not found" });

        // Same optional-window rule as create: recorded as-is, no checks.
        var (dayStartUtc, dayEndUtc) = EthiopianCalendar.DayRangeUtc(
            request.EcYear, request.EcMonth, request.EcDay);
        var startUtc = request.StartTime != null
            ? AsUtc(request.StartTime.Value) : dayStartUtc;
        var endUtc = request.EndTime != null
            ? AsUtc(request.EndTime.Value) : dayEndUtc;

        reservation.EmployeeRoleAssignmentId = request.EmployeeRoleAssignmentId;
        reservation.EcYear = request.EcYear;
        reservation.EcMonth = request.EcMonth;
        reservation.EcDay = request.EcDay;
        reservation.LocationId = request.LocationId;
        reservation.StartTime = startUtc;
        reservation.EndTime = endUtc;
        reservation.Notes = request.Notes;

        try
        {
            await _context.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            return Conflict(new
            {
                message = "This cameraman is already reserved for that day"
            });
        }

        LogAudit(id, "Updated",
            $"EC {request.EcDay:D2}/{request.EcMonth:D2}/{request.EcYear}");
        await _context.SaveChangesAsync();

        // Optional program assignment: the reservation's single program link is
        // replaced (moved to the new target, or cleared when none is chosen).
        await _reservations.SetReservationProgramAsync(
            request.EmployeeRoleAssignmentId, request.ScheduleEntryId,
            startUtc, endUtc);
        LogAudit(id, "AssignedToSchedule",
            request.ScheduleEntryId != null
                ? $"Assigned to program #{request.ScheduleEntryId.Value}"
                : "Unassigned from program");
        await _context.SaveChangesAsync();

        var result = await _reservations.GetDayReservationsAsync(
            request.EcYear, request.EcMonth, request.EcDay);
        return Ok(result);
    }

    // DELETE: api/cameramanreservations/5
    // Cancels a reservation while keeping the record for history (admin only).
    [HttpDelete("{id}")]
    public async Task<IActionResult> Cancel(
        int id, [FromBody] CancelCameramanReservationRequest? request)
    {
        if (!IsAdmin) return Forbid();

        var reservation = await _context.CameramanReservations
            .FirstOrDefaultAsync(r => r.Id == id);
        if (reservation == null) return NotFound();
        if (reservation.Status == ReservationStatus.Cancelled)
            return NoContent();

        reservation.Status = ReservationStatus.Cancelled;
        reservation.CancelledBy = Actor;
        reservation.CancelledAt = DateTime.UtcNow;
        reservation.CancelReason = request?.Reason;

        LogAudit(id, "Cancelled",
            string.IsNullOrWhiteSpace(request?.Reason) ? null : $"Reason: {request.Reason}");
        await _context.SaveChangesAsync();
        return NoContent();
    }
}
