using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace MediaScheduler.Api.Tests;

public class WorkRoleProjectionTests
{
    [Fact]
    public void ActiveRoleQueryDoesNotCastTextRoleColumnToInteger()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql("Host=localhost;Database=test;Username=test;Password=test")
            .Options;
        using var context = new ApplicationDbContext(options);

        var sql = WorkRoleProjection.ActiveForEmployee(context, 7).ToQueryString();

        Assert.Contains("\"Role\"", sql);
        Assert.DoesNotContain("::int", sql, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("::integer", sql, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("CAST", sql, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void ConvertsMaterializedRolesToNumericWorkRoleIds()
    {
        var ids = WorkRoleProjection.ToIds(
            [PersonnelRole.Reporter, PersonnelRole.Cameraman, PersonnelRole.Director]);

        Assert.Equal([1, 2, 3], ids);
    }
}
