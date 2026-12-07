using MediaScheduler.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace MediaScheduler.Api.Services;

public static class UserScheduleAssignmentPolicy
{
    public static Task<bool> HasAssignmentsAsync(
        ApplicationDbContext context,
        int employeeId,
        CancellationToken cancellationToken = default) =>
        context.EmployeeRoleAssignments
            .Where(assignment => assignment.EmployeeId == employeeId)
            .AnyAsync(
                assignment => assignment.DailyScheduleEntryPersonnel.Any(),
                cancellationToken);
}
