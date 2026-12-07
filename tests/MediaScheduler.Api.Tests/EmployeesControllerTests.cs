using MediaScheduler.Api.Controllers;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace MediaScheduler.Api.Tests;

public class EmployeesControllerTests
{
    private static ServiceProvider NewProvider(string databaseName)
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddDataProtection();
        services.AddDbContext<ApplicationDbContext>(options =>
            options.UseInMemoryDatabase(databaseName)
                .ConfigureWarnings(warnings =>
                    warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)));
        services.AddIdentityCore<ApplicationUser>()
            .AddRoles<IdentityRole>()
            .AddEntityFrameworkStores<ApplicationDbContext>()
            .AddDefaultTokenProviders();
        services.AddScoped<IAccountDeletionService, AccountDeletionService>();
        return services.BuildServiceProvider();
    }

    private static EmployeesController NewController(
        IServiceProvider services,
        ApplicationDbContext context)
    {
        var controller = new EmployeesController(
            context,
            services.GetRequiredService<UserManager<ApplicationUser>>(),
            services.GetRequiredService<IAccountDeletionService>());
        controller.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext()
        };
        return controller;
    }

    private static async Task<ApplicationUser> CreateUserAsync(
        UserManager<ApplicationUser> userManager,
        int employeeId)
    {
        var username = $"employee-{Guid.NewGuid():N}@example.test";
        var user = new ApplicationUser
        {
            UserName = username,
            Email = username,
            FullName = "Test Employee",
            EmployeeId = employeeId
        };
        var result = await userManager.CreateAsync(user, "InitialPassword@123");
        Assert.True(result.Succeeded, string.Join("; ", result.Errors.Select(error => error.Description)));
        return user;
    }

    [Fact]
    public async Task DeletionCheckReturnsEmployeeUsernameAndAssignmentStatus()
    {
        using var services = NewProvider(nameof(DeletionCheckReturnsEmployeeUsernameAndAssignmentStatus));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var employee = new Employee { EmployeeCode = "EMP-CHECK", FullName = "Test Employee" };
        context.Employees.Add(employee);
        await context.SaveChangesAsync();
        var user = await CreateUserAsync(userManager, employee.Id);
        var controller = NewController(scope.ServiceProvider, context);

        var result = await controller.GetEmployeeDeletionCheck(
            employee.Id, CancellationToken.None);

        var response = Assert.IsType<OkObjectResult>(result.Result);
        var check = Assert.IsType<EmployeeDeletionCheckResponse>(response.Value);
        Assert.Equal(employee.FullName, check.EmployeeName);
        Assert.Equal(user.UserName, check.Username);
        Assert.Equal(1, check.LinkedAccountCount);
        Assert.False(check.HasScheduleAssignments);
    }

    [Fact]
    public async Task DeleteEmployeeRejectsHistoricalScheduleAssignments()
    {
        using var services = NewProvider(nameof(DeleteEmployeeRejectsHistoricalScheduleAssignments));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var employee = new Employee { EmployeeCode = "EMP-HISTORY", FullName = "Test Employee" };
        var program = new MediaProgram { Title = "Past Program" };
        var location = new Location { LocationName = "Studio" };
        context.AddRange(employee, program, location);
        await context.SaveChangesAsync();
        var assignment = new EmployeeRoleAssignment
        {
            EmployeeId = employee.Id,
            Role = PersonnelRole.Reporter,
            IsActive = false
        };
        context.DailyScheduleEntries.Add(new DailyScheduleEntry
        {
            ProgramId = program.Id,
            LocationId = location.Id,
            StartTime = DateTime.UtcNow.AddYears(-1),
            EndTime = DateTime.UtcNow.AddYears(-1).AddHours(1),
            Status = ScheduleStatus.Withdrawn,
            PreparedBy = "Test",
            Personnel = { new DailyScheduleEntryPersonnel { EmployeeRoleAssignment = assignment } }
        });
        await context.SaveChangesAsync();
        var user = await CreateUserAsync(userManager, employee.Id);
        var controller = NewController(scope.ServiceProvider, context);

        var checkResult = await controller.GetEmployeeDeletionCheck(
            employee.Id, CancellationToken.None);
        var checkResponse = Assert.IsType<OkObjectResult>(checkResult.Result);
        var check = Assert.IsType<EmployeeDeletionCheckResponse>(checkResponse.Value);
        Assert.True(check.HasScheduleAssignments);

        var result = await controller.DeleteEmployee(employee.Id, CancellationToken.None);

        Assert.IsType<ConflictObjectResult>(result);
        Assert.NotNull(await userManager.FindByIdAsync(user.Id));
        Assert.NotNull(await context.Employees.FindAsync(employee.Id));
        Assert.Empty(await context.AuditLogs.ToListAsync());
    }

    [Fact]
    public async Task DeleteEmployeeRejectsMultipleLinkedAccounts()
    {
        using var services = NewProvider(nameof(DeleteEmployeeRejectsMultipleLinkedAccounts));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var employee = new Employee { EmployeeCode = "EMP-SHARED", FullName = "Test Employee" };
        context.Employees.Add(employee);
        await context.SaveChangesAsync();
        var firstUser = await CreateUserAsync(userManager, employee.Id);
        var secondUser = await CreateUserAsync(userManager, employee.Id);
        var controller = NewController(scope.ServiceProvider, context);

        var checkResult = await controller.GetEmployeeDeletionCheck(
            employee.Id, CancellationToken.None);
        var checkResponse = Assert.IsType<OkObjectResult>(checkResult.Result);
        var check = Assert.IsType<EmployeeDeletionCheckResponse>(checkResponse.Value);
        Assert.Equal(2, check.LinkedAccountCount);

        var result = await controller.DeleteEmployee(employee.Id, CancellationToken.None);

        Assert.IsType<ConflictObjectResult>(result);
        Assert.NotNull(await userManager.FindByIdAsync(firstUser.Id));
        Assert.NotNull(await userManager.FindByIdAsync(secondUser.Id));
        Assert.NotNull(await context.Employees.FindAsync(employee.Id));
        Assert.Empty(await context.AuditLogs.ToListAsync());
    }

    [Fact]
    public async Task DeleteEmployeePermanentlyDeletesAccountRolesAndLogsAudit()
    {
        using var services = NewProvider(nameof(DeleteEmployeePermanentlyDeletesAccountRolesAndLogsAudit));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var employee = new Employee { EmployeeCode = "EMP-DELETE", FullName = "Test Employee" };
        var program = new MediaProgram { Title = "Owned Schedule Program" };
        var location = new Location { LocationName = "Owned Schedule Location" };
        context.AddRange(employee, program, location);
        await context.SaveChangesAsync();
        var roleAssignment = new EmployeeRoleAssignment
        {
            EmployeeId = employee.Id,
            Role = PersonnelRole.Reporter,
            IsActive = true
        };
        context.EmployeeRoleAssignments.Add(roleAssignment);
        await context.SaveChangesAsync();
        var user = await CreateUserAsync(userManager, employee.Id);
        var schedule = new DailyScheduleEntry
        {
            ProgramId = program.Id,
            LocationId = location.Id,
            StartTime = DateTime.UtcNow,
            EndTime = DateTime.UtcNow.AddHours(1),
            Status = ScheduleStatus.Pending,
            PreparedBy = user.FullName,
            OwnerUserId = user.Id
        };
        context.DailyScheduleEntries.Add(schedule);
        await context.SaveChangesAsync();
        var controller = NewController(scope.ServiceProvider, context);

        var result = await controller.DeleteEmployee(employee.Id, CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        Assert.Null(await userManager.FindByIdAsync(user.Id));
        Assert.Null(await context.Employees.FindAsync(employee.Id));
        Assert.Empty(await context.EmployeeRoleAssignments.ToListAsync());
        var preservedSchedule = await context.DailyScheduleEntries.FindAsync(schedule.Id);
        Assert.NotNull(preservedSchedule);
        Assert.Null(preservedSchedule.OwnerUserId);
        var audit = Assert.Single(await context.AuditLogs.ToListAsync());
        Assert.Equal("Employee", audit.EntityType);
        Assert.Equal(employee.Id, audit.EntityId);
        Assert.Equal("Deleted", audit.Action);
        Assert.Contains(user.UserName!, audit.Details);
    }

    [Fact]
    public async Task DeleteEmployeeWithoutLinkedAccountDeletesEmployee()
    {
        using var services = NewProvider(nameof(DeleteEmployeeWithoutLinkedAccountDeletesEmployee));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var employee = new Employee { EmployeeCode = "EMP-UNLINKED", FullName = "Test Employee" };
        context.Employees.Add(employee);
        await context.SaveChangesAsync();
        var controller = NewController(scope.ServiceProvider, context);

        var result = await controller.DeleteEmployee(employee.Id, CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        Assert.Null(await context.Employees.FindAsync(employee.Id));
        var audit = Assert.Single(await context.AuditLogs.ToListAsync());
        Assert.Contains("UserName=None", audit.Details);
    }
}
