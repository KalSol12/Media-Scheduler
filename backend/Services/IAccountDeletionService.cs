using MediaScheduler.Api.Dtos;

namespace MediaScheduler.Api.Services;

public interface IAccountDeletionService
{
    Task<EmployeeDeletionCheckResponse?> GetEmployeeDeletionCheckAsync(
        int employeeId,
        CancellationToken cancellationToken);

    Task<AccountDeletionResult> DeleteEmployeeAsync(
        int employeeId,
        string performedBy,
        CancellationToken cancellationToken);

    Task<AccountDeletionResult> DeleteUserAsync(
        string userId,
        string performedBy,
        CancellationToken cancellationToken);
}
