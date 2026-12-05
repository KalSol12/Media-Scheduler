using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;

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

    private static string GeneratePassword()
    {
        const string chars =
            "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#%";
        var bytes = RandomNumberGenerator.GetBytes(10);
        return new string(bytes.Select(b => chars[b % chars.Length]).ToArray());
    }

    private async Task<object> ToDtoAsync(ApplicationUser user)
    {
        var roles = await _userManager.GetRolesAsync(user);
        var employee = user.EmployeeId == null
            ? null
            : await _context.Employees
                .Where(e => e.Id == user.EmployeeId.Value)
                .Select(e => new { e.Id, e.EmployeeCode, e.FullName, e.IsActive })
                .FirstOrDefaultAsync();
        var workRoles = user.EmployeeId == null
            ? new List<int>()
            : (await _context.EmployeeRoleAssignments
                .Where(r => r.EmployeeId == user.EmployeeId.Value && r.IsActive)
                .Select(r => r.Role)
                .ToListAsync())
                .Select(r => (int)r)
                .ToList();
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
    public async Task<IActionResult> GetUsers()
    {
        var users = await _userManager.Users.ToListAsync();
        var dtos = new List<object>();
        foreach (var user in users)
            dtos.Add(await ToDtoAsync(user));
        return Ok(dtos);
    }

    // POST: api/users — admin creates an account; returns the generated
    // password once when none was supplied.
    [HttpPost]
    public async Task<IActionResult> CreateUser(CreateUserRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Email)
            || string.IsNullOrWhiteSpace(request.FullName))
            return BadRequest(new { message = "Email and full name are required" });

        if (await _userManager.FindByEmailAsync(request.Email) != null)
            return Conflict(new { message = "A user with this email already exists" });

        var generatedPassword = string.IsNullOrWhiteSpace(request.Password)
            ? GeneratePassword()
            : request.Password!;

        var user = new ApplicationUser
        {
            UserName = request.Email,
            Email = request.Email,
            FullName = request.FullName,
            PhoneNumber = request.PhoneNumber
        };

        var result = await _userManager.CreateAsync(user, generatedPassword);
        if (!result.Succeeded)
            return BadRequest(new
            {
                errors = result.Errors.Select(e => e.Description)
            });

        var roles = request.Roles is { Length: > 0 }
            ? request.Roles
            : new[] { "Employee" };
        foreach (var role in roles)
        {
            if (await _roleManager.RoleExistsAsync(role))
                await _userManager.AddToRoleAsync(user, role);
        }

        // Optionally link (or create) the Employee record used for schedule
        // assignments and work roles.
        int? employeeId = null;
        if (!string.IsNullOrWhiteSpace(request.EmployeeCode))
        {
            var employee = await _context.Employees
                .FirstOrDefaultAsync(e => e.EmployeeCode == request.EmployeeCode);
            if (employee == null)
            {
                employee = new Employee
                {
                    EmployeeCode = request.EmployeeCode,
                    FullName = request.FullName,
                    IsActive = true
                };
                _context.Employees.Add(employee);
                await _context.SaveChangesAsync();
            }
            user.EmployeeId = employee.Id;
            await _userManager.UpdateAsync(user);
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
            }
            await _context.SaveChangesAsync();
        }

        var dto = await ToDtoAsync(user);
        return Ok(new
        {
            user = dto,
            generatedPassword = string.IsNullOrWhiteSpace(request.Password)
                ? generatedPassword
                : null
        });
    }

    // PUT: api/users/{id} — update profile, roles, work roles, active state
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateUser(string id, UpdateUserRequest request)
    {
        var user = await _userManager.FindByIdAsync(id);
        if (user == null) return NotFound();

        user.FullName = request.FullName;
        user.PhoneNumber = request.PhoneNumber;

        // Link/unlink the Employee record by code
        if (!string.IsNullOrWhiteSpace(request.EmployeeCode))
        {
            var employee = await _context.Employees
                .FirstOrDefaultAsync(e => e.EmployeeCode == request.EmployeeCode);
            if (employee == null)
            {
                employee = new Employee
                {
                    EmployeeCode = request.EmployeeCode,
                    FullName = request.FullName,
                    IsActive = true
                };
                _context.Employees.Add(employee);
                await _context.SaveChangesAsync();
            }
            user.EmployeeId = employee.Id;
        }
        else if (request.EmployeeCode == string.Empty)
        {
            user.EmployeeId = null;
        }

        var updateResult = await _userManager.UpdateAsync(user);
        if (!updateResult.Succeeded)
            return BadRequest(new
            {
                errors = updateResult.Errors.Select(e => e.Description)
            });

        // Replace login roles (keep at least one)
        if (request.Roles is { Length: > 0 })
        {
            var current = await _userManager.GetRolesAsync(user);
            await _userManager.RemoveFromRolesAsync(user, current);
            foreach (var role in request.Roles)
                if (await _roleManager.RoleExistsAsync(role))
                    await _userManager.AddToRoleAsync(user, role);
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

        // Active toggle via lockout — CheckPasswordSignInAsync refuses
        // locked-out users when LockoutEnabled is true.
        if (!request.IsActive)
        {
            user.LockoutEnabled = true;
            user.LockoutEnd = DateTimeOffset.UtcNow.AddYears(100);
        }
        else
        {
            user.LockoutEnd = null;
        }
        await _userManager.UpdateAsync(user);

        return Ok(await ToDtoAsync(user));
    }
}
