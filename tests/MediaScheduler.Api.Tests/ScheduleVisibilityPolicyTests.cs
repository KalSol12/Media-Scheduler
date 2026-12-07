using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace MediaScheduler.Api.Tests;

public class ScheduleVisibilityPolicyTests
{
    [Fact]
    public void CameramanAndDirectorWorkRolesRequireReadOnlyAccess()
    {
        Assert.True(ScheduleVisibilityPolicy.HasCrewReadOnlyRole(
            [PersonnelRole.Cameraman]));
        Assert.True(ScheduleVisibilityPolicy.HasCrewReadOnlyRole(
            [PersonnelRole.Director]));
        Assert.False(ScheduleVisibilityPolicy.HasCrewReadOnlyRole(
            [PersonnelRole.Reporter]));
        Assert.False(ScheduleVisibilityPolicy.HasCrewReadOnlyRole(
            []));
    }

    [Fact]
    public async Task CrewSeesOnlySchedulesAssignedInTheirActiveWorkRoles()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(nameof(CrewSeesOnlySchedulesAssignedInTheirActiveWorkRoles))
            .Options;
        await using var context = new ApplicationDbContext(options);

        var cameraman = new Employee { EmployeeCode = "CAM-1", FullName = "Camera" };
        var otherEmployee = new Employee { EmployeeCode = "EMP-2", FullName = "Other" };
        context.Employees.AddRange(cameraman, otherEmployee);
        await context.SaveChangesAsync();

        var cameramanRole = new EmployeeRoleAssignment
        {
            EmployeeId = cameraman.Id,
            Role = PersonnelRole.Cameraman
        };
        var directorRole = new EmployeeRoleAssignment
        {
            EmployeeId = cameraman.Id,
            Role = PersonnelRole.Director
        };
        var reporterRole = new EmployeeRoleAssignment
        {
            EmployeeId = cameraman.Id,
            Role = PersonnelRole.Reporter
        };
        var otherRole = new EmployeeRoleAssignment
        {
            EmployeeId = otherEmployee.Id,
            Role = PersonnelRole.Reporter
        };
        context.EmployeeRoleAssignments.AddRange(
            cameramanRole,
            directorRole,
            reporterRole,
            otherRole);
        await context.SaveChangesAsync();

        var ownedButNotAssigned = new DailyScheduleEntry
        {
            ProgramId = 1,
            LocationId = 1,
            StartTime = DateTime.UtcNow,
            EndTime = DateTime.UtcNow.AddHours(1),
            PreparedBy = "Camera",
            OwnerUserId = "camera-user"
        };
        var assignedToCrew = new DailyScheduleEntry
        {
            ProgramId = 2,
            LocationId = 2,
            StartTime = DateTime.UtcNow.AddHours(2),
            EndTime = DateTime.UtcNow.AddHours(3),
            PreparedBy = "Admin",
            OwnerUserId = "admin-user"
        };
        var assignedToOtherEmployee = new DailyScheduleEntry
        {
            ProgramId = 3,
            LocationId = 3,
            StartTime = DateTime.UtcNow.AddHours(4),
            EndTime = DateTime.UtcNow.AddHours(5),
            PreparedBy = "Admin",
            OwnerUserId = "admin-user"
        };
        var assignedInDifferentWorkRole = new DailyScheduleEntry
        {
            ProgramId = 4,
            LocationId = 4,
            StartTime = DateTime.UtcNow.AddHours(6),
            EndTime = DateTime.UtcNow.AddHours(7),
            PreparedBy = "Admin",
            OwnerUserId = "admin-user"
        };
        context.DailyScheduleEntries.AddRange(
            ownedButNotAssigned,
            assignedToCrew,
            assignedToOtherEmployee,
            assignedInDifferentWorkRole);
        await context.SaveChangesAsync();

        context.DailyScheduleEntryPersonnel.AddRange(
            new DailyScheduleEntryPersonnel
            {
                DailyScheduleEntryId = assignedToCrew.Id,
                EmployeeRoleAssignmentId = cameramanRole.Id
            },
            new DailyScheduleEntryPersonnel
            {
                DailyScheduleEntryId = assignedToOtherEmployee.Id,
                EmployeeRoleAssignmentId = otherRole.Id
            },
            new DailyScheduleEntryPersonnel
            {
                DailyScheduleEntryId = assignedInDifferentWorkRole.Id,
                EmployeeRoleAssignmentId = directorRole.Id
            });
        await context.SaveChangesAsync();

        var visibleIds = await ScheduleVisibilityPolicy
            .AssignedToCrew(
                context.DailyScheduleEntries,
                cameraman.Id,
                [PersonnelRole.Cameraman])
            .Select(schedule => schedule.Id)
            .ToListAsync();

        Assert.Equal([assignedToCrew.Id], visibleIds);
        Assert.DoesNotContain(ownedButNotAssigned.Id, visibleIds);
        Assert.DoesNotContain(assignedToOtherEmployee.Id, visibleIds);
        Assert.DoesNotContain(assignedInDifferentWorkRole.Id, visibleIds);
    }
}
