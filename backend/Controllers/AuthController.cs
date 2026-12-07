using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;

namespace MediaScheduler.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class AuthController : ControllerBase
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly SignInManager<ApplicationUser> _signInManager;
    private readonly ApplicationDbContext _context;
    private readonly IConfiguration _config;

    public AuthController(
        UserManager<ApplicationUser> userManager,
        SignInManager<ApplicationUser> signInManager,
        ApplicationDbContext context,
        IConfiguration config)
    {
        _userManager = userManager;
        _signInManager = signInManager;
        _context = context;
        _config = config;
    }

    public record RegisterRequest(string Email, string Password, string FullName, string? EmployeeCode);
    public record LoginRequest(string Email, string Password);

    // POST: api/auth/register  (self-registration -> Employee role)
    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register(RegisterRequest request)
    {
        var linkError = EmployeeAccountPolicy.ValidateLink(
            ["Employee"],
            request.EmployeeCode,
            hasWorkRoles: false);
        if (linkError != null)
            return BadRequest(new { message = linkError });

        var employeeCode = request.EmployeeCode!.Trim();
        await using var transaction = await _context.Database.BeginTransactionAsync();
        var employee = await _context.Employees
            .FirstOrDefaultAsync(e => e.EmployeeCode == employeeCode);
        if (employee != null && await _userManager.Users.AnyAsync(
            existing => existing.EmployeeId == employee.Id))
        {
            return Conflict(new
            {
                message = "This employee is already linked to a login account"
            });
        }

        var user = new ApplicationUser
        {
            UserName = request.Email,
            Email = request.Email,
            FullName = request.FullName
        };

        var result = await _userManager.CreateAsync(user, request.Password);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors.Select(e => e.Description) });

        var roleResult = await _userManager.AddToRoleAsync(user, "Employee");
        if (!roleResult.Succeeded)
            return BadRequest(new
            {
                errors = roleResult.Errors.Select(error => error.Description)
            });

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
                errors = linkResult.Errors.Select(error => error.Description)
            });

        await _context.SaveChangesAsync();
        await transaction.CommitAsync();
        return Ok(new { message = "Registered successfully" });
    }

    // POST: api/auth/login
    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var user = await _userManager.FindByEmailAsync(request.Email);
        if (user == null)
            return Unauthorized(new { message = "Invalid email or password" });

        var check = await _signInManager.CheckPasswordSignInAsync(user, request.Password, lockoutOnFailure: false);
        if (!check.Succeeded)
            return Unauthorized(new { message = "Invalid email or password" });

        var roles = await _userManager.GetRolesAsync(user);
        var workRoles = await GetWorkRolesAsync(user);
        var token = GenerateJwt(user, roles);

        return Ok(new
        {
            token,
            user = new
            {
                id = user.Id,
                email = user.Email,
                fullName = user.FullName,
                employeeId = user.EmployeeId,
                workRoles,
                roles
            }
        });
    }

    // GET: api/auth/me
    [HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        var user = await _userManager.FindByIdAsync(userId!);
        if (user == null) return Unauthorized();

        var roles = await _userManager.GetRolesAsync(user);
        var workRoles = await GetWorkRolesAsync(user);
        return Ok(new
        {
            id = user.Id,
            email = user.Email,
            fullName = user.FullName,
            employeeId = user.EmployeeId,
            workRoles,
            roles
        });
    }

    private async Task<int[]> GetWorkRolesAsync(ApplicationUser user)
    {
        if (user.EmployeeId == null) return Array.Empty<int>();

        var roles = await WorkRoleProjection
            .ActiveForEmployee(_context, user.EmployeeId.Value)
            .ToArrayAsync();
        return WorkRoleProjection.ToIds(roles);
    }

    private string GenerateJwt(ApplicationUser user, IList<string> roles)
    {
        var key = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(_config["Jwt:Key"] ?? "dev-only-insecure-key-change-me-0123456789abcdef"));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id),
            new(ClaimTypes.Email, user.Email ?? string.Empty),
            new(ClaimTypes.Name, user.FullName)
        };
        claims.AddRange(roles.Select(r => new Claim(ClaimTypes.Role, r)));

        var token = new JwtSecurityToken(
            issuer: _config["Jwt:Issuer"] ?? "MediaScheduler",
            audience: _config["Jwt:Audience"] ?? "MediaScheduler",
            claims: claims,
            expires: DateTime.UtcNow.AddHours(8),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
