using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using System.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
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

        /// <summary>Checks schedule assignments and linked accounts before deletion.</summary>
        [HttpGet("{id}/deletion-check")]
        [Authorize(Roles = "Admin")]
        [ProducesResponseType(typeof(EmployeeDeletionCheckResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<ActionResult<EmployeeDeletionCheckResponse>> GetEmployeeDeletionCheck(
            int id,
            CancellationToken cancellationToken)
        {
            var employee = await _context.Employees
                .AsNoTracking()
                .FirstOrDefaultAsync(existing => existing.Id == id, cancellationToken);
            if (employee == null)
                return NotFound();

            var linkedUserNames = await _userManager.Users
                .Where(user => user.EmployeeId == id)
                .Select(user => user.UserName)
                .ToListAsync(cancellationToken);
            var hasScheduleAssignments =
                await UserScheduleAssignmentPolicy.HasAssignmentsAsync(
                    _context, id, cancellationToken);

            return Ok(new EmployeeDeletionCheckResponse(
                employee.Id,
                employee.FullName,
                linkedUserNames.Count == 1 ? linkedUserNames[0] : null,
                linkedUserNames.Count,
                hasScheduleAssignments));
        }

        // DELETE: api/Employees/5
        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> DeleteEmployee(
            int id,
            CancellationToken cancellationToken)
        {
            var employee = await _context.Employees
                .FirstOrDefaultAsync(existing => existing.Id == id, cancellationToken);
            if (employee == null)
                return NotFound();

            await using var transaction =
                await _context.Database.BeginTransactionAsync(
                    IsolationLevel.Serializable, cancellationToken);
            if (await UserScheduleAssignmentPolicy.HasAssignmentsAsync(
                _context, id, cancellationToken))
                return Conflict(new
                {
                    message = "This employee has past or current schedule assignments, so it cannot be deleted."
                });

            var linkedUsers = await _userManager.Users
                .Where(user => user.EmployeeId == id)
                .ToListAsync(cancellationToken);
            if (linkedUsers.Count > 1)
                return Conflict(new
                {
                    message = "This employee is linked to multiple login accounts; resolve the duplicate links first"
                });

            var linkedUser = linkedUsers.SingleOrDefault();
            if (linkedUser != null)
            {
                var ownedSchedules = await _context.DailyScheduleEntries
                    .Where(schedule => schedule.OwnerUserId == linkedUser.Id)
                    .ToListAsync(cancellationToken);
                foreach (var schedule in ownedSchedules)
                    schedule.OwnerUserId = null;

                var deleteResult = await _userManager.DeleteAsync(linkedUser);
                if (!deleteResult.Succeeded)
                    return BadRequest(new
                    {
                        errors = deleteResult.Errors.Select(error => error.Description)
                    });
            }

            var roleAssignments = await _context.EmployeeRoleAssignments
                .Where(assignment => assignment.EmployeeId == employee.Id)
                .ToListAsync(cancellationToken);
            _context.EmployeeRoleAssignments.RemoveRange(roleAssignments);
            _context.Employees.Remove(employee);
            _context.AuditLogs.Add(new AuditLog
            {
                EntityType = "Employee",
                EntityId = employee.Id,
                Action = "Deleted",
                PerformedBy = User?.Identity?.Name ?? "System",
                Details = $"EmployeeCode={employee.EmployeeCode}; FullName={employee.FullName}; UserName={linkedUser?.UserName ?? "None"}",
                PerformedAt = DateTime.UtcNow
            });

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return NoContent();
        }
    }
}
