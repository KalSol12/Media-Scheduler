using System.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;

namespace MediaScheduler.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Admin")]
public class UsersController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly RoleManager<IdentityRole> _roleManager;
    private readonly ApplicationDbContext _context;

    public UsersController(
        UserManager<ApplicationUser> userManager,
        RoleManager<IdentityRole> roleManager,
        ApplicationDbContext context)
    {
        
        _userManager = userManager;
        _roleManager = roleManager;
        _context = context;
    }

    public record CreateUserRequest(
        string Email,
        string FullName,
        string? PhoneNumber,
        string? EmployeeCode,
        string[]? Roles,
        int[]? WorkRoles,
        string? Password);

    public record UpdateUserRequest(
        string FullName,
        string? PhoneNumber,
        string? EmployeeCode,
        string[]? Roles,
        int[]? WorkRoles,
        bool IsActive);

    private async Task<object> ToDtoAsync(
        ApplicationUser user,
        CancellationToken cancellationToken = default)
    {
        var roles = await _userManager.GetRolesAsync(user);
        var employee = user.EmployeeId == null
            ? null
            : await _context.Employees
                .Where(e => e.Id == user.EmployeeId.Value)
                .Select(e => new { e.Id, e.EmployeeCode, e.FullName, e.IsActive })
                .FirstOrDefaultAsync(cancellationToken);
        var workRoles = user.EmployeeId == null
            ? new List<int>()
            : (await _context.EmployeeRoleAssignments
                .Where(r => r.EmployeeId == user.EmployeeId.Value && r.IsActive)
                .Select(r => r.Role)
                .ToListAsync(cancellationToken))
                .Select(r => (int)r)
                .ToList();
        var hasScheduleAssignments = user.EmployeeId != null
            && await UserScheduleAssignmentPolicy.HasAssignmentsAsync(
                _context, user.EmployeeId.Value, cancellationToken);
        return new
        {
            id = user.Id,
            email = user.Email,
            fullName = user.FullName,
            phoneNumber = user.PhoneNumber,
            employeeId = user.EmployeeId,
            employeeCode = employee != null
                ? (string?)employee.EmployeeCode : null,
            roles,
            workRoles,
            hasScheduleAssignments,
            isActive = !(user.LockoutEnabled
                && user.LockoutEnd.HasValue
                && user.LockoutEnd.Value > DateTimeOffset.UtcNow)
        };
    }

    // GET: api/users/roles — assignable login roles
    [HttpGet("roles")]
    public async Task<IActionResult> GetRoles()
        => Ok((await _roleManager.Roles.Select(r => r.Name).ToListAsync())
            .Where(n => n != null));

    // GET: api/users
    [HttpGet]
    public async Task<IActionResult> GetUsers(CancellationToken cancellationToken)
    {
        var users = await _userManager.Users.ToListAsync(cancellationToken);
        var dtos = new List<object>();
        foreach (var user in users)
            dtos.Add(await ToDtoAsync(user, cancellationToken));
        return Ok(dtos);
    }

    [HttpGet("unlinked-employees")]
    public async Task<IActionResult> GetUnlinkedEmployees()
    {
        var linkedEmployeeIds = _userManager.Users
            .Where(user => user.EmployeeId != null)
            .Select(user => user.EmployeeId!.Value);
        var employees = await _context.Employees
            .Where(employee => !linkedEmployeeIds.Contains(employee.Id))
            .OrderBy(employee => employee.FullName)
            .Select(employee => new
            {
                employee.Id,
                employee.EmployeeCode,
                employee.FullName,
                employee.IsActive,
                employee.CreatedAt
            })
            .ToListAsync();

        return Ok(employees);
    }

    [HttpGet("link-issues")]
    public async Task<IActionResult> GetLinkIssues()
    {
        var links = await _userManager.Users
            .Where(user => user.EmployeeId != null)
            .Select(user => new
            {
                EmployeeId = user.EmployeeId!.Value,
                user.Email
            })
            .ToListAsync();
        var duplicateLinks = links
            .GroupBy(link => link.EmployeeId)
            .Where(group => group.Count() > 1)
            .Select(group => new
            {
                employeeId = group.Key,
                emails = group.Select(link => link.Email).ToArray()
            })
            .ToList();

        return Ok(duplicateLinks);
    }

    // POST: api/users — admin creates an account; returns the generated
    // password once when none was supplied.
    [HttpPost]
    public async Task<IActionResult> CreateUser(CreateUserRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email)
            || string.IsNullOrWhiteSpace(request.FullName))
            return BadRequest(new { message = "Email and full name are required" });

        var roles = (request.Roles ?? new[] { "Employee" })
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        var roleError = EmployeeAccountPolicy.ValidateLoginRoleSelection(roles);
        if (roleError != null)
            return BadRequest(new { message = roleError });
        var linkError = EmployeeAccountPolicy.ValidateLink(
            roles,
            request.EmployeeCode,
            request.WorkRoles is { Length: > 0 });
        if (linkError != null)
            return BadRequest(new { message = linkError });
        foreach (var role in roles)
        {
            if (!await _roleManager.RoleExistsAsync(role))
                return BadRequest(new { message = $"Unknown login role: {role}" });
        }

        var employeeCode = request.EmployeeCode?.Trim();
        var generatedPassword = string.IsNullOrWhiteSpace(request.Password)
            ? TemporaryPasswordGenerator.Generate()
            : request.Password;

        var user = new ApplicationUser
        {
            UserName = request.Email,
            Email = request.Email,
            FullName = request.FullName,
            PhoneNumber = request.PhoneNumber
        };

        await using var transaction = await _context.Database.BeginTransactionAsync();

        if (await _userManager.FindByEmailAsync(request.Email) != null)
            return Conflict(new { message = "A user with this email already exists" });

        var result = await _userManager.CreateAsync(user, generatedPassword);
        if (!result.Succeeded)
            return BadRequest(new
            {
                errors = result.Errors.Select(e => e.Description)
            });

        foreach (var role in roles)
        {
            var roleResult = await _userManager.AddToRoleAsync(user, role);
            if (!roleResult.Succeeded)
                return BadRequest(new
                {
                    errors = roleResult.Errors.Select(e => e.Description)
                });
        }

        int? employeeId = null;
        if (!string.IsNullOrWhiteSpace(employeeCode))
        {
            var employee = await _context.Employees
                .FirstOrDefaultAsync(e => e.EmployeeCode == employeeCode);
            if (employee == null)
            {
                employee = new Employee
                {
                    EmployeeCode = employeeCode,
                    FullName = request.FullName,
                    IsActive = true
                };
                _context.Employees.Add(employee);
                await _context.SaveChangesAsync();
            }
            else if (await _userManager.Users.AnyAsync(
                existing => existing.EmployeeId == employee.Id))
            {
                return Conflict(new
                {
                    message = "This employee is already linked to a login account"
                });
            }

            employee.FullName = request.FullName;
            user.EmployeeId = employee.Id;
            if (!employee.IsActive)
            {
                user.LockoutEnabled = true;
                user.LockoutEnd = DateTimeOffset.UtcNow.AddYears(100);
            }
            var linkResult = await _userManager.UpdateAsync(user);
            if (!linkResult.Succeeded)
                return BadRequest(new
                {
                    errors = linkResult.Errors.Select(e => e.Description)
                });
            employeeId = employee.Id;
        }

        // Work-role assignments (Reporter/Cameraman/Director)
        if (employeeId != null && request.WorkRoles is { Length: > 0 })
        {
            foreach (var roleValue in request.WorkRoles.Distinct())
            {
                if (!Enum.IsDefined(typeof(PersonnelRole), roleValue)) continue;
                var role = (PersonnelRole)roleValue;
                var exists = await _context.EmployeeRoleAssignments.AnyAsync(r =>
                    r.EmployeeId == employeeId.Value && r.Role == role);
                if (!exists)
                    _context.EmployeeRoleAssignments.Add(new EmployeeRoleAssignment
                    {
                        EmployeeId = employeeId.Value,
                        Role = role,
                        IsActive = true
                    });
                else
                {
                    var assignment = await _context.EmployeeRoleAssignments
                        .FirstAsync(r => r.EmployeeId == employeeId.Value && r.Role == role);
                    assignment.IsActive = true;
                }
            }
            await _context.SaveChangesAsync();
        }

        var dto = await ToDtoAsync(user);
        await transaction.CommitAsync();
        return Ok(new
        {
            user = dto,
            generatedPassword = string.IsNullOrWhiteSpace(request.Password)
                ? generatedPassword
                : null
        });
    }

    /// <summary>Regenerates an account's temporary password.</summary>
    [HttpPost("{id}/regenerate-password")]
    [ProducesResponseType(typeof(RegeneratePasswordResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RegeneratePassword(
        string id,
        CancellationToken cancellationToken)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();

        cancellationToken.ThrowIfCancellationRequested();
        var password = TemporaryPasswordGenerator.Generate();
        var resetToken = await _userManager.GeneratePasswordResetTokenAsync(user);
        var result = await _userManager.ResetPasswordAsync(user, resetToken, password);
        if (!result.Succeeded)
            return BadRequest(new
            {
                errors = result.Errors.Select(error => error.Description)
            });

        return Ok(new RegeneratePasswordResponse(password));
    }

    /// <summary>Permanently deletes an unassigned account and its linked employee records.</summary>
    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> DeleteUser(
        string id,
        CancellationToken cancellationToken)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();

        await using var transaction =
            await _context.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken);

        if (user.EmployeeId is int employeeId)
        {
            if (await _userManager.Users.AnyAsync(
                existing => existing.EmployeeId == employeeId && existing.Id != id,
                cancellationToken))
            {
                return Conflict(new
                {
                    message = "This employee is linked to multiple login accounts; resolve the duplicate links first"
                });
            }

            if (await UserScheduleAssignmentPolicy.HasAssignmentsAsync(
                _context, employeeId, cancellationToken))
            {
                return Conflict(new
                {
                    message = "This employee has schedule assignments, so this account cannot be deleted."
                });
            }
        }

        var employee = user.EmployeeId is int linkedEmployeeId
            ? await _context.Employees.FirstOrDefaultAsync(
                existing => existing.Id == linkedEmployeeId,
                cancellationToken)
            : null;
        if (user.EmployeeId != null && employee == null)
            return Conflict(new { message = "The linked employee record was not found" });

        var ownedSchedules = await _context.DailyScheduleEntries
            .Where(schedule => schedule.OwnerUserId == user.Id)
            .ToListAsync(cancellationToken);
        foreach (var schedule in ownedSchedules)
            schedule.OwnerUserId = null;

        var deleteResult = await _userManager.DeleteAsync(user);
        if (!deleteResult.Succeeded)
            return BadRequest(new
            {
                errors = deleteResult.Errors.Select(error => error.Description)
            });

        if (employee != null)
        {
            var assignments = await _context.EmployeeRoleAssignments
                .Where(assignment => assignment.EmployeeId == employee.Id)
                .ToListAsync(cancellationToken);
            _context.EmployeeRoleAssignments.RemoveRange(assignments);
            _context.Employees.Remove(employee);
            _context.AuditLogs.Add(new AuditLog
            {
                EntityType = "Employee",
                EntityId = employee.Id,
                Action = "Deleted",
                PerformedBy = User?.Identity?.Name ?? "System",
                Details = $"EmployeeCode={employee.EmployeeCode}; FullName={employee.FullName}; UserName={user.UserName}",
                PerformedAt = DateTime.UtcNow
            });
            await _context.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return NoContent();
    }

    // PUT: api/users/{id} — update profile, roles, work roles, active state
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateUser(string id, UpdateUserRequest request)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();

        var currentRoles = await _userManager.GetRolesAsync(user);
        var currentRoleArray = currentRoles.ToArray();
        if (request.Roles == null
            && EmployeeAccountPolicy.ValidateLoginRoleSelection(currentRoleArray) != null)
        {
            return Conflict(new
            {
                message = "This account does not have exactly one supported login role. Choose one explicitly before updating."
            });
        }

        var desiredRoles = request.Roles == null
            ? currentRoleArray
            : request.Roles.Distinct(StringComparer.Ordinal).ToArray();
        var roleError = EmployeeAccountPolicy.ValidateLoginRoleSelection(desiredRoles);
        if (roleError != null)
            return BadRequest(new { message = roleError });
        var requestedEmployeeCode = request.EmployeeCode?.Trim();
        var linkError = EmployeeAccountPolicy.ValidateLink(
            desiredRoles,
            requestedEmployeeCode ?? (user.EmployeeId == null ? null : "linked"),
            request.WorkRoles is { Length: > 0 });
        if (linkError != null)
            return BadRequest(new { message = linkError });
        foreach (var role in desiredRoles)
        {
            if (!await _roleManager.RoleExistsAsync(role))
                return BadRequest(new { message = $"Unknown login role: {role}" });
        }

        await using var transaction = await _context.Database.BeginTransactionAsync();
        var employee = user.EmployeeId == null
            ? null
            : await _context.Employees.FindAsync(user.EmployeeId.Value);

        if (employee != null)
        {
            if (request.EmployeeCode == string.Empty)
                return BadRequest(new
                {
                    message = "An employee login cannot be unlinked from its employee record"
                });

            if (!string.IsNullOrWhiteSpace(requestedEmployeeCode)
                && !string.Equals(
                    requestedEmployeeCode,
                    employee.EmployeeCode,
                    StringComparison.Ordinal))
            {
                var matchingEmployee = await _context.Employees
                    .FirstOrDefaultAsync(e => e.EmployeeCode == requestedEmployeeCode);
                if (matchingEmployee != null && matchingEmployee.Id != employee.Id)
                    return Conflict(new
                    {
                        message = "That employee code belongs to another employee"
                    });

                employee.EmployeeCode = requestedEmployeeCode;
            }

            employee.FullName = request.FullName;
        }
        else if (!string.IsNullOrWhiteSpace(requestedEmployeeCode))
        {
            employee = await _context.Employees
                .FirstOrDefaultAsync(e => e.EmployeeCode == requestedEmployeeCode);
            if (employee == null)
            {
                employee = new Employee
                {
                    EmployeeCode = requestedEmployeeCode,
                    FullName = request.FullName,
                    IsActive = true
                };
                _context.Employees.Add(employee);
                await _context.SaveChangesAsync();
            }
            else if (await _userManager.Users.AnyAsync(
                existing => existing.EmployeeId == employee.Id && existing.Id != user.Id))
            {
                return Conflict(new
                {
                    message = "This employee is already linked to another login account"
                });
            }

            user.EmployeeId = employee.Id;
        }

        if (desiredRoles.Contains("Employee", StringComparer.Ordinal)
            && employee == null)
        {
            return BadRequest(new
            {
                message = "An employee code is required for employee login and work roles."
            });
        }

        if (request.WorkRoles is { Length: > 0 } && employee == null)
            return BadRequest(new { message = "Work roles require a linked employee" });

        user.FullName = request.FullName;
        user.PhoneNumber = request.PhoneNumber;
        if (employee != null)
            employee.IsActive = request.IsActive;

        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded)
            return BadRequest(new
            {
                errors = updateResult.Errors.Select(e => e.Description)
            });

        if (request.Roles != null)
        {
            var removeResult = await _userManager.RemoveFromRolesAsync(user, currentRoles);
            if (!removeResult.Succeeded)
                return BadRequest(new
                {
                    errors = removeResult.Errors.Select(e => e.Description)
                });
            foreach (var role in desiredRoles)
            {
                var addResult = await _userManager.AddToRoleAsync(user, role);
                if (!addResult.Succeeded)
                    return BadRequest(new
                    {
                        errors = addResult.Errors.Select(e => e.Description)
                    });
            }
        }

        // Sync work-role assignments on the linked employee
        if (user.EmployeeId != null)
        {
            var existing = await _context.EmployeeRoleAssignments
                .Where(r => r.EmployeeId == user.EmployeeId.Value)
                .ToListAsync();
            var desired = (request.WorkRoles ?? Array.Empty<int>())
                .Where(v => Enum.IsDefined(typeof(PersonnelRole), v))
                .Select(v => (PersonnelRole)v)
                .ToHashSet();

            foreach (var ra in existing)
            {
                var want = desired.Contains(ra.Role);
                if (want && !ra.IsActive) ra.IsActive = true;
                else if (!want && ra.IsActive) ra.IsActive = false;
            }
            foreach (var role in desired)
            {
                if (!existing.Any(r => r.Role == role))
                    _context.EmployeeRoleAssignments.Add(new EmployeeRoleAssignment
                    {
                        EmployeeId = user.EmployeeId.Value,
                        Role = role,
                        IsActive = true
                    });
            }
            await _context.SaveChangesAsync();
        }

        if (!request.IsActive)
        {
            user.LockoutEnabled = true;
            user.LockoutEnd = DateTimeOffset.UtcNow.AddYears(100);
        }
        else
        {
            user.LockoutEnd = null;
        }
        var statusResult = await _userManager.UpdateAsync(user);
        if (!statusResult.Succeeded)
            return BadRequest(new
            {
                errors = statusResult.Errors.Select(e => e.Description)
            });

        await _context.SaveChangesAsync();
        var updatedUser = await ToDtoAsync(user);
        await transaction.CommitAsync();
        return Ok(updatedUser);
    }
}
