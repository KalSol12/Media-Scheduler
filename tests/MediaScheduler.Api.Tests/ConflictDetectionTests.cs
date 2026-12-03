using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace MediaScheduler.Api.Tests;

public class ConflictDetectionTests
{
    private static ApplicationDbContext NewContext(string name)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(name)
            .Options;
        return new ApplicationDbContext(options);
    }

    private static async Task<(int locId, int schedId)> SeedLocationAndScheduleAsync(
        ApplicationDbContext ctx,
        DateTime start,
        DateTime end,
        ScheduleStatus status = ScheduleStatus.Approved)
    {
        var loc = new Location { LocationName = "Studio A" };
        ctx.Locations.Add(loc);
        await ctx.SaveChangesAsync();

        var s = new DailyScheduleEntry
        {
            ProgramId = 1,
            LocationId = loc.Id,
            StartTime = start,
            EndTime = end,
            Status = status,
            PreparedBy = "Test"
        };
        ctx.DailyScheduleEntries.Add(s);
        await ctx.SaveChangesAsync();
        return (loc.Id, s.Id);
    }

    private static DailyScheduleEntry Requested(int locationId, DateTime start, DateTime end)
        => new()
        {
            ProgramId = 2,
            LocationId = locationId,
            StartTime = start,
            EndTime = end,
            Status = ScheduleStatus.Pending,
            PreparedBy = "Test"
        };

    [Fact]
    public async Task Overlapping_Location_Is_Flagged()
    {
        await using var ctx = NewContext(nameof(Overlapping_Location_Is_Flagged));
        var (locId, _) = await SeedLocationAndScheduleAsync(
            ctx, new DateTime(2026, 1, 1, 9, 0, 0), new DateTime(2026, 1, 1, 10, 0, 0));

        var svc = new ConflictDetectionService(ctx);
        var conflicts = await svc.DetectConflictsAsync(
            Requested(locId, new DateTime(2026, 1, 1, 9, 30, 0), new DateTime(2026, 1, 1, 10, 30, 0)));

        Assert.Contains(conflicts, c => c.Type == "Location");
    }

    [Fact]
    public async Task Adjacent_Schedules_Are_Allowed()
    {
        await using var ctx = NewContext(nameof(Adjacent_Schedules_Are_Allowed));
        var (locId, _) = await SeedLocationAndScheduleAsync(
            ctx, new DateTime(2026, 1, 1, 9, 0, 0), new DateTime(2026, 1, 1, 10, 0, 0));

        var svc = new ConflictDetectionService(ctx);
        var conflicts = await svc.DetectConflictsAsync(
            Requested(locId, new DateTime(2026, 1, 1, 10, 0, 0), new DateTime(2026, 1, 1, 11, 0, 0)));

        Assert.DoesNotContain(conflicts, c => c.Type == "Location");
    }

    [Fact]
    public async Task Rejected_And_Withdrawn_Do_Not_Reserve()
    {
        await using var ctx = NewContext(nameof(Rejected_And_Withdrawn_Do_Not_Reserve));
        var (locId, _) = await SeedLocationAndScheduleAsync(
            ctx, new DateTime(2026, 1, 1, 9, 0, 0), new DateTime(2026, 1, 1, 10, 0, 0),
            ScheduleStatus.Rejected);
        await SeedLocationAndScheduleAsync(
            ctx, new DateTime(2026, 1, 1, 11, 0, 0), new DateTime(2026, 1, 1, 12, 0, 0),
            ScheduleStatus.Withdrawn);

        var svc = new ConflictDetectionService(ctx);
        var conflicts = await svc.DetectConflictsAsync(
            Requested(locId, new DateTime(2026, 1, 1, 9, 30, 0), new DateTime(2026, 1, 1, 10, 30, 0)));

        Assert.DoesNotContain(conflicts, c => c.Type == "Location");
    }

    [Fact]
    public async Task Same_Employee_Different_Role_Is_A_Conflict()
    {
        await using var ctx = NewContext(nameof(Same_Employee_Different_Role_Is_A_Conflict));

        var emp = new Employee { EmployeeCode = "E1", FullName = "Abebe" };
        ctx.Employees.Add(emp);
        var reporter = new EmployeeRoleAssignment { EmployeeId = emp.Id, Role = PersonnelRole.Reporter };
        var cameraman = new EmployeeRoleAssignment { EmployeeId = emp.Id, Role = PersonnelRole.Cameraman };
        ctx.EmployeeRoleAssignments.AddRange(reporter, cameraman);

        var (locId, schedAId) = await SeedLocationAndScheduleAsync(
            ctx, new DateTime(2026, 1, 1, 9, 0, 0), new DateTime(2026, 1, 1, 10, 0, 0));
        var schedB = new DailyScheduleEntry
        {
            ProgramId = 2,
            LocationId = locId + 100, // different location to isolate personnel check
            StartTime = new DateTime(2026, 1, 1, 9, 30, 0),
            EndTime = new DateTime(2026, 1, 1, 10, 30, 0),
            Status = ScheduleStatus.Pending,
            PreparedBy = "Test"
        };
        ctx.DailyScheduleEntries.Add(schedB);
        await ctx.SaveChangesAsync();

        // Employee is Reporter on schedule A...
        ctx.DailyScheduleEntryPersonnel.Add(new DailyScheduleEntryPersonnel
        {
            ScheduleId = schedAId,
            EmployeeRoleAssignmentId = reporter.Id
        });
        await ctx.SaveChangesAsync();

        var svc = new ConflictDetectionService(ctx);
        // ...and is now being assigned as Cameraman on overlapping schedule B
        var conflict = await svc.DetectEmployeeConflictAsync(schedB.Id, emp.Id);

        Assert.NotNull(conflict);
        Assert.Equal("Personnel", conflict!.Type);
    }

    [Fact]
    public async Task Same_Employee_NonOverlapping_Is_Allowed()
    {
        await using var ctx = NewContext(nameof(Same_Employee_NonOverlapping_Is_Allowed));

        var emp = new Employee { EmployeeCode = "E2", FullName = "Chaltu" };
        ctx.Employees.Add(emp);
        var reporter = new EmployeeRoleAssignment { EmployeeId = emp.Id, Role = PersonnelRole.Reporter };
        var cameraman = new EmployeeRoleAssignment { EmployeeId = emp.Id, Role = PersonnelRole.Cameraman };
        ctx.EmployeeRoleAssignments.AddRange(reporter, cameraman);

        var (_, schedAId) = await SeedLocationAndScheduleAsync(
            ctx, new DateTime(2026, 1, 1, 9, 0, 0), new DateTime(2026, 1, 1, 10, 0, 0));
        var schedB = new DailyScheduleEntry
        {
            ProgramId = 2,
            LocationId = 999,
            StartTime = new DateTime(2026, 1, 1, 10, 0, 0), // adjacent - allowed
            EndTime = new DateTime(2026, 1, 1, 11, 0, 0),
            Status = ScheduleStatus.Pending,
            PreparedBy = "Test"
        };
        ctx.DailyScheduleEntries.Add(schedB);
        await ctx.SaveChangesAsync();

        ctx.DailyScheduleEntryPersonnel.Add(new DailyScheduleEntryPersonnel
        {
            ScheduleId = schedAId,
            EmployeeRoleAssignmentId = reporter.Id
        });
        await ctx.SaveChangesAsync();

        var svc = new ConflictDetectionService(ctx);
        var conflict = await svc.DetectEmployeeConflictAsync(schedB.Id, emp.Id);

        Assert.Null(conflict);
    }
}
