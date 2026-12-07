using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace MediaScheduler.Api.Tests;

public class UserScheduleAssignmentPolicyTests
{
    private static ApplicationDbContext NewContext(string name)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(name)
            .Options;
        return new ApplicationDbContext(options);
    }

    [Fact]
    public async Task EmployeeWithoutScheduleAssignmentsCanBeDeleted()
    {
        await using var context = NewContext(nameof(EmployeeWithoutScheduleAssignmentsCanBeDeleted));
        var employee = new Employee { EmployeeCode = "EMP-001", FullName = "Test Employee" };
        context.Employees.Add(employee);
        await context.SaveChangesAsync();
        context.EmployeeRoleAssignments.Add(new EmployeeRoleAssignment
        {
            EmployeeId = employee.Id,
            Role = PersonnelRole.Reporter,
            IsActive = true
        });
        await context.SaveChangesAsync();

        var hasAssignments = await UserScheduleAssignmentPolicy.HasAssignmentsAsync(
            context, employee.Id);

        Assert.False(hasAssignments);
    }

    [Fact]
    public async Task HistoricalScheduleAssignmentsBlockDeletion()
    {
        await using var context = NewContext(nameof(HistoricalScheduleAssignmentsBlockDeletion));
        var employee = new Employee { EmployeeCode = "EMP-002", FullName = "Test Employee" };
        var program = new MediaProgram { Title = "Historical Program" };
        var location = new Location { LocationName = "Studio" };
        context.AddRange(employee, program, location);
        await context.SaveChangesAsync();

        var assignment = new EmployeeRoleAssignment
        {
            EmployeeId = employee.Id,
            Role = PersonnelRole.Reporter,
            IsActive = false
        };
        var schedule = new DailyScheduleEntry
        {
            ProgramId = program.Id,
            LocationId = location.Id,
            StartTime = DateTime.UtcNow.AddYears(-1),
            EndTime = DateTime.UtcNow.AddYears(-1).AddHours(1),
            Status = ScheduleStatus.Withdrawn,
            PreparedBy = "Test",
            Personnel = { new DailyScheduleEntryPersonnel { EmployeeRoleAssignment = assignment } }
        };
        context.DailyScheduleEntries.Add(schedule);
        await context.SaveChangesAsync();

        var hasAssignments = await UserScheduleAssignmentPolicy.HasAssignmentsAsync(
            context, employee.Id);

        Assert.True(hasAssignments);
    }
}
