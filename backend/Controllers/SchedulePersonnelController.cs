using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using System.Security.Claims;

namespace MediaScheduler.Api.Controllers
{
    [Route("api/schedulepersonnel")]
    [ApiController]
    [Authorize]
    public class DailyScheduleEntryPersonnelController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly ConflictDetectionService _conflictDetection;
        private readonly UserManager<ApplicationUser> _userManager;

        public DailyScheduleEntryPersonnelController(
            ApplicationDbContext context,
            ConflictDetectionService conflictDetection,
            UserManager<ApplicationUser> userManager)
        {
            _context = context;
            _conflictDetection = conflictDetection;
            _userManager = userManager;
        }

        private string? CurrentUserId =>
            User.FindFirstValue(ClaimTypes.NameIdentifier);

        private bool IsAdmin => User.IsInRole("Admin");

        private async Task<bool> IsViewOnlyAsync()
        {
            if (IsAdmin) return false;
            if (User.IsInRole("Manager") || User.IsInRole("AssistantManager"))
                return true;

            var userId = CurrentUserId;
            if (userId == null) return false;

            var employeeId = await _userManager.Users
                .Where(user => user.Id == userId)
                .Select(user => user.EmployeeId)
                .SingleOrDefaultAsync();
            if (employeeId == null) return false;

            var workRoles = await _context.EmployeeRoleAssignments
                .Where(assignment =>
                    assignment.EmployeeId == employeeId.Value
                    && assignment.IsActive
                    && (assignment.Role == PersonnelRole.Cameraman
                        || assignment.Role == PersonnelRole.Director))
                .Select(assignment => assignment.Role)
                .ToListAsync();
            return ScheduleVisibilityPolicy.HasCrewReadOnlyRole(workRoles);
        }

        private void LogPersonnelAudit(int scheduleId, string action, string details)
            => _context.AuditLogs.Add(new AuditLog
            {
                EntityType = "DailyScheduleEntryPersonnel",
                EntityId = scheduleId,
                Action = action,
                PerformedBy = User.Identity?.Name ?? "System",
                Details = details,
                PerformedAt = DateTime.UtcNow
            });

        // Personnel may be changed by the schedule owner while it is a Draft
        // or ChangesRequested. Admins may additionally assign personnel while
        // a schedule is Pending (review-stage cameraman assignment).
        private ActionResult? CheckCanEditSchedule(DailyScheduleEntry? entry)
        {
            if (entry == null) return NotFound(new { message = "DailyScheduleEntry not found" });
            var ownerEditable = entry.Status == ScheduleStatus.Draft
                || entry.Status == ScheduleStatus.ChangesRequested;
            var adminReviewEditable = IsAdmin && entry.Status == ScheduleStatus.Pending;
            if (!ownerEditable && !adminReviewEditable)
                return BadRequest(new { message = "Personnel can only be changed on Draft, ChangesRequested, or (for admins) Pending schedules" });
            if (entry.OwnerUserId != CurrentUserId && !IsAdmin)
                return Forbid();
            return null;
        }

        // GET: api/DailyScheduleEntryPersonnel
        // Personnel is visible read-only on every schedule, including Drafts —
        // write permissions are enforced per-endpoint.
        [HttpGet]
        public async Task<ActionResult<IEnumerable<DailyScheduleEntryPersonnel>>> GetDailyScheduleEntryPersonnel()
        {
            return await _context.DailyScheduleEntryPersonnel.ToListAsync();
        }

        // GET: api/DailyScheduleEntryPersonnel/5
        [HttpGet("{id}")]
        public async Task<ActionResult<DailyScheduleEntryPersonnel>> GetDailyScheduleEntryPersonnel(int id)
        {
            var schedulePersonnel = await _context.DailyScheduleEntryPersonnel.FindAsync(id);

            if (schedulePersonnel == null)
            {
                return NotFound();
            }

            return schedulePersonnel;
        }

        // PUT: api/DailyScheduleEntryPersonnel/5
        // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
        [HttpPut("{id}")]
        public async Task<IActionResult> PutDailyScheduleEntryPersonnel(int id, DailyScheduleEntryPersonnel schedulePersonnel)
        {
            if (await IsViewOnlyAsync()) return Forbid();
            if (id != schedulePersonnel.Id)
            {
                return BadRequest();
            }

            var targetEntry = await _context.DailyScheduleEntries
                .FindAsync(schedulePersonnel.DailyScheduleEntryId);
            var editError = CheckCanEditSchedule(targetEntry);
            if (editError != null) return editError;

            _context.Entry(schedulePersonnel).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!DailyScheduleEntryPersonnelExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            return NoContent();
        }

        // POST: api/DailyScheduleEntryPersonnel
        // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
        [HttpPost]
        public async Task<ActionResult<DailyScheduleEntryPersonnel>> PostDailyScheduleEntryPersonnel(DailyScheduleEntryPersonnel schedulePersonnel)
        {
            if (await IsViewOnlyAsync()) return Forbid();
            var targetEntry = await _context.DailyScheduleEntries
                .FindAsync(schedulePersonnel.DailyScheduleEntryId);
            var editError = CheckCanEditSchedule(targetEntry);
            if (editError != null) return editError;

            // Resolve the employee behind this role assignment (with employee for active check)
            var ra = await _context.EmployeeRoleAssignments
                .Include(r => r.Employee)
                .FirstOrDefaultAsync(r => r.Id == schedulePersonnel.EmployeeRoleAssignmentId);
            if (ra == null)
                return BadRequest(new { errors = new { employeeRoleAssignmentId = "Invalid role assignment" } });

            // Role must be active and the employee must be active
            if (!ra.IsActive)
                return BadRequest(new { message = $"The {ra.Role} role assignment is deactivated" });
            if (ra.Employee == null || !ra.Employee.IsActive)
                return BadRequest(new { message = "This employee is inactive" });

            // Employees may only self-assign the Reporter role; cameramen and
            // directors are assigned by administrators during review.
            if ((ra.Role == PersonnelRole.Cameraman
                    || ra.Role == PersonnelRole.Director)
                && !IsAdmin)
                return Forbid();

            // Duplicate guard: same employee under the same role on this schedule
            var duplicate = await _context.DailyScheduleEntryPersonnel.AnyAsync(sp =>
                sp.DailyScheduleEntryId == schedulePersonnel.DailyScheduleEntryId
                && sp.EmployeeRoleAssignmentId == schedulePersonnel.EmployeeRoleAssignmentId);
            if (duplicate)
                return Conflict(new { message = "This person is already assigned to the schedule in this role" });

            // Cross-role conflict check: the same employee cannot be double-booked
            var conflict = await _conflictDetection.DetectEmployeeConflictAsync(
                schedulePersonnel.DailyScheduleEntryId, ra.EmployeeId);
            if (conflict != null)
            {
                return Conflict(new
                {
                    message = conflict.Message,
                    details = conflict.Details,
                    conflictingScheduleId = conflict.ConflictingScheduleId
                });
            }

            _context.DailyScheduleEntryPersonnel.Add(schedulePersonnel);
            LogPersonnelAudit(schedulePersonnel.DailyScheduleEntryId, "Assigned",
                $"RoleAssignmentId={schedulePersonnel.EmployeeRoleAssignmentId}");
            await _context.SaveChangesAsync();

            return CreatedAtAction("GetDailyScheduleEntryPersonnel", new { id = schedulePersonnel.Id }, schedulePersonnel);
        }

        // DELETE: api/DailyScheduleEntryPersonnel/5
        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteDailyScheduleEntryPersonnel(int id)
        {
            if (await IsViewOnlyAsync()) return Forbid();
            var schedulePersonnel = await _context.DailyScheduleEntryPersonnel
                .Include(sp => sp.DailyScheduleEntry)
                .FirstOrDefaultAsync(sp => sp.Id == id);
            if (schedulePersonnel == null)
            {
                return NotFound();
            }

            var editError = CheckCanEditSchedule(schedulePersonnel.DailyScheduleEntry);
            if (editError != null) return editError;

            LogPersonnelAudit(schedulePersonnel.DailyScheduleEntryId, "Removed",
                $"RoleAssignmentId={schedulePersonnel.EmployeeRoleAssignmentId}");
            _context.DailyScheduleEntryPersonnel.Remove(schedulePersonnel);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        private bool DailyScheduleEntryPersonnelExists(int id)
        {
            return _context.DailyScheduleEntryPersonnel.Any(e => e.Id == id);
        }
    }
}
