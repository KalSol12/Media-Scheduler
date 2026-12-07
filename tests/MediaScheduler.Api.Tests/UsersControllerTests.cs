using MediaScheduler.Api.Controllers;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace MediaScheduler.Api.Tests;

public class UsersControllerTests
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

    private static UsersController NewController(
        IServiceProvider services,
        ApplicationDbContext context) =>
        new(
            services.GetRequiredService<UserManager<ApplicationUser>>(),
            services.GetRequiredService<RoleManager<IdentityRole>>(),
            context,
            services.GetRequiredService<IAccountDeletionService>());

    private static async Task<ApplicationUser> CreateUserAsync(
        UserManager<ApplicationUser> userManager,
        int? employeeId = null)
    {
        var email = $"user-{Guid.NewGuid():N}@example.test";
        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            FullName = "Test User",
            EmployeeId = employeeId
        };
        var result = await userManager.CreateAsync(user, "InitialPassword@123");
        Assert.True(result.Succeeded, string.Join("; ", result.Errors.Select(error => error.Description)));
        return user;
    }

    [Fact]
    public async Task RegeneratePasswordReplacesPasswordAndReturnsItOnce()
    {
        using var services = NewProvider(nameof(RegeneratePasswordReplacesPasswordAndReturnsItOnce));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var user = await CreateUserAsync(userManager);
        var controller = NewController(scope.ServiceProvider, context);

        var result = await controller.RegeneratePassword(user.Id, CancellationToken.None);

        var response = Assert.IsType<Microsoft.AspNetCore.Mvc.OkObjectResult>(result);
        var body = Assert.IsType<RegeneratePasswordResponse>(response.Value);
        var password = body.GeneratedPassword;
        Assert.True(await userManager.CheckPasswordAsync(user, password));
        Assert.False(await userManager.CheckPasswordAsync(user, "InitialPassword@123"));
    }

    [Fact]
    public async Task DeleteUserRejectsEmployeeWithHistoricalScheduleAssignment()
    {
        using var services = NewProvider(nameof(DeleteUserRejectsEmployeeWithHistoricalScheduleAssignment));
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

        var result = await controller.DeleteUser(user.Id, CancellationToken.None);

        Assert.IsType<Microsoft.AspNetCore.Mvc.ConflictObjectResult>(result);
        Assert.Null(user.LockoutEnd);
        Assert.True(employee.IsActive);
        Assert.NotNull(await userManager.FindByIdAsync(user.Id));
    }

    [Fact]
    public async Task DeleteUserPermanentlyDeletesAccountWithoutLinkedEmployee()
    {
        using var services = NewProvider(nameof(DeleteUserPermanentlyDeletesAccountWithoutLinkedEmployee));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var user = await CreateUserAsync(userManager);
        var controller = NewController(scope.ServiceProvider, context);

        var result = await controller.DeleteUser(user.Id, CancellationToken.None);

        Assert.IsType<Microsoft.AspNetCore.Mvc.NoContentResult>(result);
        Assert.Null(await userManager.FindByIdAsync(user.Id));
        Assert.Empty(await context.Employees.ToListAsync());
    }

    [Fact]
    public async Task DeleteUserRejectsEmployeeSharedByMultipleAccounts()
    {
        using var services = NewProvider(nameof(DeleteUserRejectsEmployeeSharedByMultipleAccounts));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var employee = new Employee { EmployeeCode = "EMP-SHARED", FullName = "Test Employee" };
        context.Employees.Add(employee);
        await context.SaveChangesAsync();
        var user = await CreateUserAsync(userManager, employee.Id);
        await CreateUserAsync(userManager, employee.Id);
        var controller = NewController(scope.ServiceProvider, context);

        var result = await controller.DeleteUser(user.Id, CancellationToken.None);

        Assert.IsType<Microsoft.AspNetCore.Mvc.ConflictObjectResult>(result);
        Assert.NotNull(await userManager.FindByIdAsync(user.Id));
        Assert.NotNull(await context.Employees.FindAsync(employee.Id));
    }

    [Fact]
    public async Task DeleteUserPermanentlyDeletesUnassignedAccountEmployeeAndUnusedRoles()
    {
        using var services = NewProvider(nameof(DeleteUserPermanentlyDeletesUnassignedAccountEmployeeAndUnusedRoles));
        using var scope = services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var employee = new Employee { EmployeeCode = "EMP-UNUSED", FullName = "Test Employee" };
        context.Employees.Add(employee);
        await context.SaveChangesAsync();
        var assignment = new EmployeeRoleAssignment
        {
            EmployeeId = employee.Id,
            Role = PersonnelRole.Reporter,
            IsActive = true
        };
        context.EmployeeRoleAssignments.Add(assignment);
        await context.SaveChangesAsync();
        var user = await CreateUserAsync(userManager, employee.Id);
        var program = new MediaProgram { Title = "Owned Schedule Program" };
        var location = new Location { LocationName = "Owned Schedule Location" };
        context.AddRange(program, location);
        await context.SaveChangesAsync();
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

        var result = await controller.DeleteUser(user.Id, CancellationToken.None);

        Assert.IsType<Microsoft.AspNetCore.Mvc.NoContentResult>(result);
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
}
