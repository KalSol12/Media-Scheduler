using MediaScheduler.Api.Models;

namespace MediaScheduler.Api.Dtos;

/// <summary>Read model for a cameraman reservation shown in the daily schedule.</summary>
public class CameramanReservationDto
{
    public int Id { get; set; }

    public int EmployeeRoleAssignmentId { get; set; }

    public int EmployeeId { get; set; }

    public string? EmployeeName { get; set; }

    public string? EmployeeCode { get; set; }

    public int EcYear { get; set; }

    public int EcMonth { get; set; }

    public int EcDay { get; set; }

    public string EthiopianDate { get; set; } = string.Empty;

    // Optional location the reserved cameraman is stationed at.
    public int? LocationId { get; set; }

    public string? LocationName { get; set; }

    // True when that optional location is already used by an overlapping
    // program or another reservation. Informational only — it never blocks
    // saving a reservation.
    public bool LocationOverlap { get; set; }

    // Human-readable list of what already uses the location in this window.
    public string? LocationOverlapDetail { get; set; }

    public DateTime StartTime { get; set; }

    public DateTime EndTime { get; set; }

    public ReservationStatus Status { get; set; }

    public string? Notes { get; set; }

    public string? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public string? CancelledBy { get; set; }

    public DateTime? CancelledAt { get; set; }

    public string? CancelReason { get; set; }

    // True when the reservation has a program of its own planned (stored on the
    // reservation). Independent of the actual schedule.
    public bool IsAssigned { get; set; }

    // The program recorded on the reservation itself, when one was chosen.
    public int? AssignedScheduleEntryId { get; set; }

    // Title of that program, shown instead of the raw entry id.
    public string? AssignedProgramTitle { get; set; }

    // True when the reservation covers the whole EC day rather than an
    // optional standby window.
    public bool IsWholeDay { get; set; }
}

/// <summary>Payload for reserving one or more cameramen for a whole EC day.</summary>
public class CreateCameramanReservationRequest
{
    public int EcYear { get; set; }

    public int EcMonth { get; set; }

    public int EcDay { get; set; }

    // Employee role assignment IDs (Cameraman role) to reserve for the day.
    public List<int> EmployeeRoleAssignmentIds { get; set; } = new();

    // Optional standby window. Recorded as-is with no conflict check and no
    // restriction; when omitted the reservation covers the whole EC day.
    public DateTime? StartTime { get; set; }

    public DateTime? EndTime { get; set; }

    // Optional program (schedule entry) the reserved cameraman(s) plan to
    // cover. Stored on the reservation itself — the actual schedule entry is
    // never modified.
    public int? ScheduleEntryId { get; set; }

    // Optional location the reserved cameraman is stationed at. A booked
    // location never blocks the reservation.
    public int? LocationId { get; set; }

    public string? Notes { get; set; }
}

/// <summary>Payload for cancelling a reservation while keeping its history.</summary>
public class CancelCameramanReservationRequest
{
    public string? Reason { get; set; }
}

/// <summary>
/// Payload for editing an existing reservation (admin only): move it to
/// another cameraman and/or another EC day, or change its notes.
/// </summary>
public class UpdateCameramanReservationRequest
{
    public int EmployeeRoleAssignmentId { get; set; }

    public int EcYear { get; set; }

    public int EcMonth { get; set; }

    public int EcDay { get; set; }

    // Optional standby window, recorded as-is with no conflict check. When
    // omitted the reservation covers the whole EC day.
    public DateTime? StartTime { get; set; }

    public DateTime? EndTime { get; set; }

    // Optional program (schedule entry) recorded on the reservation itself (see
    // the create request). The actual schedule entry is never modified.
    public int? ScheduleEntryId { get; set; }

    // Optional location the reserved cameraman is stationed at (see create).
    public int? LocationId { get; set; }

    public string? Notes { get; set; }
}
