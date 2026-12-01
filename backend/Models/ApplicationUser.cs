using Microsoft.AspNetCore.Identity;

namespace MediaScheduler.Api.Models;

public class ApplicationUser : IdentityUser
{
    public string FullName { get; set; } = string.Empty;

    // Link to the Employee record used for scheduling assignments
    public int? EmployeeId { get; set; }
    public Employee? Employee { get; set; }
}
