using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace MediaScheduler.Api.Services;

/// <summary>
/// Read visibility for daily cameraman reservations. This reuses the existing
/// employee/role-assignment architecture — there is no separate role system:
/// administrators see every reservation, an employee holding an active
/// Cameraman role assignment sees only their own reservations, an employee
/// holding an active Reporter role assignment may view reservations read-only,
/// and every other employee sees nothing.
/// </summary>
public static class CameramanReservationVisibilityPolicy
{
    public static async Task<CameramanReservationVisibility> ResolveAsync(
        ApplicationDbContext context, int? employeeId, bool isAdmin)
    {
        if (isAdmin) return CameramanReservationVisibility.All;
        if (employeeId == null) return CameramanReservationVisibility.None;

        var roles = await context.EmployeeRoleAssignments
            .Where(r => r.EmployeeId == employeeId.Value && r.IsActive)
            .Select(r => r.Role)
            .ToListAsync();

        // A cameraman sees only the reservations that are their own.
        if (roles.Contains(PersonnelRole.Cameraman))
            return CameramanReservationVisibility.Own(employeeId.Value);

        // Reporters may view reservations (read-only); anyone else may not.
        if (roles.Contains(PersonnelRole.Reporter))
            return CameramanReservationVisibility.All;

        return CameramanReservationVisibility.None;
    }
}

/// <summary>Who may read cameraman reservations and how far they may see.</summary>
public sealed record CameramanReservationVisibility(bool ViewAll, int? EmployeeId)
{
    public static readonly CameramanReservationVisibility All = new(true, null);
    public static readonly CameramanReservationVisibility None = new(false, null);

    public static CameramanReservationVisibility Own(int employeeId)
        => new(false, employeeId);

    /// <summary>False when the caller must not see any reservation row.</summary>
    public bool CanView => ViewAll || EmployeeId != null;

    /// <summary>Employee filter to apply to read queries; null means no filter.</summary>
    public int? RestrictToEmployeeId => ViewAll ? null : EmployeeId;
}
