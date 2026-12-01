namespace MediaScheduler.Api.Models;

public class EmployeeRoleAssignment
{
    public int Id { get; set; }

    public int EmployeeId { get; set; }

    public PersonnelRole Role { get; set; }

    // Deactivated roles cannot be used for new assignments but preserve history
    public bool IsActive { get; set; } = true;

    // Relationship
    public Employee? Employee { get; set; }

    public ICollection<DailyScheduleEntryPersonnel> DailyScheduleEntryPersonnel { get; set; }
        = new List<DailyScheduleEntryPersonnel>();
}
