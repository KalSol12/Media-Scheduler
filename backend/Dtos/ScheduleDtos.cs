using MediaScheduler.Api.Models;

namespace MediaScheduler.Api.Dtos;

public class ScheduleDto
{
    public int Id { get; set; }

    public int? ProgramId { get; set; }

    public string? ProgramTitle { get; set; }

    public int LocationId { get; set; }

    public string? LocationName { get; set; }

    public DateTime StartTime { get; set; }

    public DateTime EndTime { get; set; }

    public ScheduleStatus Status { get; set; }

    public bool IsReserve { get; set; }

    public string? StatusComment { get; set; }

    public string? WorkContent { get; set; }

    public string? EthiopianDate { get; set; }

    public string? EthiopianTime { get; set; }

    public string? PreparedBy { get; set; }

    public string? OwnerUserId { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime LastUpdatedAt { get; set; }

    public ApprovalDto? Approval { get; set; }

    public List<SchedulePersonnelDto> Personnel { get; set; } = new();
}

public class SchedulePersonnelDto
{
    public int Id { get; set; }

    public int ScheduleId { get; set; }

    public int EmployeeRoleAssignmentId { get; set; }

    public int EmployeeId { get; set; }

    public PersonnelRole? Role { get; set; }

    public string? EmployeeName { get; set; }
}

public class ApprovalDto
{
    public int Id { get; set; }

    public int ScheduleId { get; set; }

    public ApprovalDecision Decision { get; set; }

    public string Comments { get; set; } = string.Empty;

    public DateTime DecidedAt { get; set; }
}

public class StatusCommentRequest
{
    public string? Comment { get; set; }
}
