using MediaScheduler.Api.Models;

namespace MediaScheduler.Api.Services;

public static class ScheduleVisibilityPolicy
{
    public static bool HasCrewReadOnlyRole(
        IReadOnlyCollection<PersonnelRole> workRoles)
        => workRoles.Contains(PersonnelRole.Cameraman)
            || workRoles.Contains(PersonnelRole.Director);

    public static IQueryable<DailyScheduleEntry> AssignedToCrew(
        IQueryable<DailyScheduleEntry> schedules,
        int employeeId,
        IReadOnlyCollection<PersonnelRole> workRoles)
        => schedules.Where(schedule => schedule.Personnel.Any(personnel =>
            personnel.EmployeeRoleAssignment != null
            && personnel.EmployeeRoleAssignment.EmployeeId == employeeId
            && workRoles.Contains(personnel.EmployeeRoleAssignment.Role)));
}
