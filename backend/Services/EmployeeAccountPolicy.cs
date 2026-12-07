namespace MediaScheduler.Api.Services;

public static class EmployeeAccountPolicy
{
    public static string? ValidateLoginRoleSelection(
        IReadOnlyCollection<string> loginRoles)
    {
        if (loginRoles.Count != 1)
            return "Choose exactly one login role.";

        if (loginRoles.Single() is not (
            "Employee" or "Admin" or "Manager" or "AssistantManager"))
        {
            return "Choose a supported login role.";
        }

        return null;
    }

    public static string? ValidateLink(
        IEnumerable<string> loginRoles,
        string? employeeCode,
        bool hasWorkRoles)
    {
        if ((loginRoles.Contains("Employee", StringComparer.Ordinal) || hasWorkRoles)
            && string.IsNullOrWhiteSpace(employeeCode))
        {
            return "An employee code is required for employee login and work roles.";
        }

        return null;
    }
}
