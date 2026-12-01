namespace MediaScheduler.Api.Models;

public class Employee
{
    public int Id { get; set; }

    public string EmployeeCode { get; set; } = string.Empty;

    public string FullName { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;

    public DateTimeOffset CreatedAt { get; set; }
        = DateTimeOffset.UtcNow;

    // An employee can have multiple roles
    public ICollection<EmployeeRoleAssignment> Roles { get; set; }
        = new List<EmployeeRoleAssignment>();
}

