namespace MediaScheduler.Api.Dtos;

/// <summary>Reports whether an employee may be permanently deleted.</summary>
public sealed record EmployeeDeletionCheckResponse(
    int EmployeeId,
    string EmployeeName,
    string? Username,
    int LinkedAccountCount,
    bool HasScheduleAssignments);
