using System.ComponentModel.DataAnnotations.Schema;

namespace MediaScheduler.Api.Models;

public class DailyScheduleEntryPersonnel
{
    public int Id { get; set; }

    public int DailyScheduleEntryId { get; set; }

    // API compatibility: the JSON field is still "scheduleId"
    [NotMapped]
    public int ScheduleId
    {
        get => DailyScheduleEntryId;
        set => DailyScheduleEntryId = value;
    }

    public int EmployeeRoleAssignmentId { get; set; }

    // Relationships
    public DailyScheduleEntry? DailyScheduleEntry { get; set; }

    public EmployeeRoleAssignment? EmployeeRoleAssignment { get; set; }
}
