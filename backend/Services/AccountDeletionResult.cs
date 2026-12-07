namespace MediaScheduler.Api.Services;

public enum AccountDeletionStatus
{
    Deleted,
    NotFound,
    HasScheduleAssignments,
    MultipleLinkedAccounts,
    LinkedEmployeeNotFound,
    IdentityFailure
}

public sealed record AccountDeletionResult(
    AccountDeletionStatus Status,
    IReadOnlyList<string>? Errors = null);
