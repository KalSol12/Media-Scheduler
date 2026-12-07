using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;

namespace MediaScheduler.Api.Services;

public static class WorkRoleProjection
{
    public static IQueryable<PersonnelRole> ActiveForEmployee(
        ApplicationDbContext context,
        int employeeId)
        => context.EmployeeRoleAssignments
            .Where(assignment =>
                assignment.EmployeeId == employeeId
                && assignment.IsActive)
            .Select(assignment => assignment.Role);

    public static int[] ToIds(IEnumerable<PersonnelRole> roles)
        => roles.Select(role => (int)role).ToArray();
}
