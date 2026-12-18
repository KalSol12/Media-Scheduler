namespace MediaScheduler.Api.Models;

public enum ReservationStatus
{
    Active = 0,
    Cancelled = 1
}

/// <summary>
/// A whole-day reservation of a cameraman for one Ethiopian calendar day.
/// Reservations are independent of program schedules: they simply mark a
/// cameraman as set aside for that day so an administrator can assign them to a
/// program later (including emergency replacements). The reservation record is
/// never deleted when the cameraman is assigned to a program — cancelling only
/// flips <see cref="Status"/> so the history is preserved.
/// </summary>
public class CameramanReservation
{
    public int Id { get; set; }

    // The cameraman's (active) role assignment this reservation is for.
    public int EmployeeRoleAssignmentId { get; set; }

    public EmployeeRoleAssignment? EmployeeRoleAssignment { get; set; }

    // Ethiopian calendar day the reservation covers.
    public int EcYear { get; set; }

    public int EcMonth { get; set; }

    public int EcDay { get; set; }

    // Optional location the reserved cameraman is set aside at. A location that
    // is already booked never blocks the reservation — the overlap is only
    // surfaced to the UI.
    public int? LocationId { get; set; }

    public Location? Location { get; set; }

    // Optional program this reservation plans to cover, stored on the
    // reservation itself so selecting a program never adds to or removes the
    // cameraman from the actual schedule entry.
    public int? ScheduleEntryId { get; set; }

    public DailyScheduleEntry? ScheduleEntry { get; set; }

    // UTC interval covering the entire Ethiopian calendar day (local UTC+3
    // midnight to midnight). Stored so the reservation overlaps program
    // schedules using the same comparison used by conflict detection.
    public DateTime StartTime { get; set; }

    public DateTime EndTime { get; set; }

    public ReservationStatus Status { get; set; } = ReservationStatus.Active;

    public string? Notes { get; set; }

    public string? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public string? CancelledBy { get; set; }

    public DateTime? CancelledAt { get; set; }

    public string? CancelReason { get; set; }
}
