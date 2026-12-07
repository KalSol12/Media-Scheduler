using MediaScheduler.Api.Services;

namespace MediaScheduler.Api.Tests;

public class EmployeeAccountPolicyTests
{
    [Fact]
    public void ExactlyOneSupportedLoginRoleIsRequired()
    {
        Assert.Null(EmployeeAccountPolicy.ValidateLoginRoleSelection(["Admin"]));
        Assert.NotNull(EmployeeAccountPolicy.ValidateLoginRoleSelection([]));
        Assert.NotNull(EmployeeAccountPolicy.ValidateLoginRoleSelection(["Admin", "Manager"]));
        Assert.NotNull(EmployeeAccountPolicy.ValidateLoginRoleSelection(["Supervisor"]));
    }

    [Fact]
    public void EmployeeLoginRequiresEmployeeCode()
    {
        var error = EmployeeAccountPolicy.ValidateLink(
            ["Employee"],
            null,
            hasWorkRoles: false);

        Assert.NotNull(error);
    }

    [Fact]
    public void WorkRolesRequireEmployeeCode()
    {
        var error = EmployeeAccountPolicy.ValidateLink(
            ["Admin"],
            null,
            hasWorkRoles: true);

        Assert.NotNull(error);
    }

    [Fact]
    public void AdminOnlyAccountDoesNotRequireEmployeeLink()
    {
        var error = EmployeeAccountPolicy.ValidateLink(
            ["Admin"],
            null,
            hasWorkRoles: false);

        Assert.Null(error);
    }

    [Fact]
    public void LinkedEmployeeCodeAllowsEmployeeLogin()
    {
        var error = EmployeeAccountPolicy.ValidateLink(
            ["Employee"],
            "EMP-001",
            hasWorkRoles: false);

        Assert.Null(error);
    }
}
