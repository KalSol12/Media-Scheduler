using System.Data;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace MediaScheduler.Api.Services;

public sealed class AccountDeletionService(
    ApplicationDbContext context,
    UserManager<ApplicationUser> userManager) : IAccountDeletionService
{
    public async Task<EmployeeDeletionCheckResponse?> GetEmployeeDeletionCheckAsync(
        int employeeId,
        CancellationToken cancellationToken)
    {
        var employee = await context.Employees
            .AsNoTracking()
            .FirstOrDefaultAsync(existing => existing.Id == employeeId, cancellationToken);
        if (employee == null)
            return null;

        var linkedUserNames = await userManager.Users
            .Where(user => user.EmployeeId == employeeId)
            .Select(user => user.UserName)
            .ToListAsync(cancellationToken);
        var hasScheduleAssignments =
            await UserScheduleAssignmentPolicy.HasAssignmentsAsync(
                context, employeeId, cancellationToken);

        return new EmployeeDeletionCheckResponse(
            employee.Id,
            employee.FullName,
            linkedUserNames.Count == 1 ? linkedUserNames[0] : null,
            linkedUserNames.Count,
            hasScheduleAssignments);
    }

    public Task<AccountDeletionResult> DeleteEmployeeAsync(
        int employeeId,
        string performedBy,
        CancellationToken cancellationToken) =>
        DeleteCoreAsync(employeeId, null, performedBy, cancellationToken);

    public Task<AccountDeletionResult> DeleteUserAsync(
        string userId,
        string performedBy,
        CancellationToken cancellationToken) =>
        DeleteCoreAsync(null, userId, performedBy, cancellationToken);

    private async Task<AccountDeletionResult> DeleteCoreAsync(
        int? requestedEmployeeId,
        string? requestedUserId,
        string performedBy,
        CancellationToken cancellationToken)
    {
        await using var transaction = await context.Database.BeginTransactionAsync(
            IsolationLevel.Serializable, cancellationToken);

        ApplicationUser? requestedUser = null;
        var employeeId = requestedEmployeeId;
        if (requestedUserId != null)
        {
            requestedUser = await userManager.Users
                .FirstOrDefaultAsync(user => user.Id == requestedUserId, cancellationToken);
            if (requestedUser == null)
                return new(AccountDeletionStatus.NotFound);

            employeeId = requestedUser.EmployeeId;
        }

        Employee? employee = null;
        var linkedUsers = new List<ApplicationUser>();
        if (employeeId is int linkedEmployeeId)
        {
            employee = await context.Employees
                .FirstOrDefaultAsync(
                    existing => existing.Id == linkedEmployeeId,
                    cancellationToken);
            if (employee == null)
            {
                return new(requestedUser == null
                    ? AccountDeletionStatus.NotFound
                    : AccountDeletionStatus.LinkedEmployeeNotFound);
            }

            if (await UserScheduleAssignmentPolicy.HasAssignmentsAsync(
                context, linkedEmployeeId, cancellationToken))
                return new(AccountDeletionStatus.HasScheduleAssignments);

            linkedUsers = await userManager.Users
                .Where(user => user.EmployeeId == linkedEmployeeId)
                .ToListAsync(cancellationToken);
            if (linkedUsers.Count > 1)
                return new(AccountDeletionStatus.MultipleLinkedAccounts);

            if (requestedUser != null
                && linkedUsers.All(user => user.Id != requestedUser.Id))
                return new(AccountDeletionStatus.LinkedEmployeeNotFound);
        }

        var userToDelete = requestedUser ?? linkedUsers.SingleOrDefault();
        if (userToDelete != null)
        {
            var ownedSchedules = await context.DailyScheduleEntries
                .Where(schedule => schedule.OwnerUserId == userToDelete.Id)
                .ToListAsync(cancellationToken);
            foreach (var schedule in ownedSchedules)
                schedule.OwnerUserId = null;

            var deleteResult = await userManager.DeleteAsync(userToDelete);
            if (!deleteResult.Succeeded)
            {
                return new(
                    AccountDeletionStatus.IdentityFailure,
                    deleteResult.Errors.Select(error => error.Description).ToArray());
            }
        }

        if (employee != null)
        {
            var roleAssignments = await context.EmployeeRoleAssignments
                .Where(assignment => assignment.EmployeeId == employee.Id)
                .ToListAsync(cancellationToken);
            context.EmployeeRoleAssignments.RemoveRange(roleAssignments);
            context.Employees.Remove(employee);
            context.AuditLogs.Add(new AuditLog
            {
                EntityType = "Employee",
                EntityId = employee.Id,
                Action = "Deleted",
                PerformedBy = performedBy,
                Details = $"EmployeeCode={employee.EmployeeCode}; FullName={employee.FullName}; UserName={userToDelete?.UserName ?? "None"}",
                PerformedAt = DateTime.UtcNow
            });
        }

        await context.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new(AccountDeletionStatus.Deleted);
    }
}
