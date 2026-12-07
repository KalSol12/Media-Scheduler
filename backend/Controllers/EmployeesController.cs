using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using Microsoft.AspNetCore.Authorization;

namespace MediaScheduler.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class EmployeesController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly UserManager<ApplicationUser> _userManager;

        public EmployeesController(
            ApplicationDbContext context,
            UserManager<ApplicationUser> userManager)
        {
            _context = context;
            _userManager = userManager;
        }

        // GET: api/Employees
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Employee>>> GetEmployees()
        {
            return await _context.Employees.ToListAsync();
        }

        // GET: api/Employees/5
        [HttpGet("{id}")]
        public async Task<ActionResult<Employee>> GetEmployee(int id)
        {
            var employee = await _context.Employees.FindAsync(id);

            if (employee == null)
            {
                return NotFound();
            }

            return employee;
        }

        // PUT: api/Employees/5
        // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
        [HttpPut("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> PutEmployee(int id, Employee employee)
        {
            if (id != employee.Id)
            {
                return BadRequest();
            }

            var existing = await _context.Employees.FindAsync(id);
            if (existing == null)
                return NotFound();

            if (await _context.Employees.AnyAsync(
                other => other.Id != id && other.EmployeeCode == employee.EmployeeCode))
                return Conflict(new { message = "That employee code is already in use" });

            var linkedUsers = await _userManager.Users
                .Where(user => user.EmployeeId == id)
                .ToListAsync();
            if (linkedUsers.Count > 1)
                return Conflict(new
                {
                    message = "This employee is linked to multiple login accounts; resolve the duplicate links first"
                });

            await using var transaction = await _context.Database.BeginTransactionAsync();
            existing.EmployeeCode = employee.EmployeeCode;
            existing.FullName = employee.FullName;
            existing.IsActive = employee.IsActive;

            if (linkedUsers.Count == 1)
            {
                var linkedUser = linkedUsers[0];
                linkedUser.FullName = employee.FullName;
                if (employee.IsActive)
                {
                    linkedUser.LockoutEnd = null;
                }
                else
                {
                    linkedUser.LockoutEnabled = true;
                    linkedUser.LockoutEnd = DateTimeOffset.UtcNow.AddYears(100);
                }

                var updateResult = await _userManager.UpdateAsync(linkedUser);
                if (!updateResult.Succeeded)
                    return BadRequest(new
                    {
                        errors = updateResult.Errors.Select(error => error.Description)
                    });
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();
            return NoContent();
        }

        // POST: api/Employees
        // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
        [HttpPost]
        [Authorize(Roles = "Admin")]
        public IActionResult PostEmployee()
        {
            return Conflict(new
            {
                message = "Create employees through user management so each employee receives a login account"
            });
        }

        // DELETE: api/Employees/5
        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> DeleteEmployee(int id)
        {
            var employee = await _context.Employees.FindAsync(id);
            if (employee == null)
            {
                return NotFound();
            }

            var linkedUsers = await _userManager.Users
                .Where(user => user.EmployeeId == id)
                .ToListAsync();
            if (linkedUsers.Count > 1)
                return Conflict(new
                {
                    message = "This employee is linked to multiple login accounts; resolve the duplicate links first"
                });

            await using var transaction = await _context.Database.BeginTransactionAsync();
            employee.IsActive = false;
            if (linkedUsers.Count == 1)
            {
                var linkedUser = linkedUsers[0];
                linkedUser.LockoutEnabled = true;
                linkedUser.LockoutEnd = DateTimeOffset.UtcNow.AddYears(100);
                var updateResult = await _userManager.UpdateAsync(linkedUser);
                if (!updateResult.Succeeded)
                    return BadRequest(new
                    {
                        errors = updateResult.Errors.Select(error => error.Description)
                    });
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return NoContent();
        }
    }
}
