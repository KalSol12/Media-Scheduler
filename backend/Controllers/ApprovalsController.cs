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

namespace MediaScheduler.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class ApprovalsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;
        private readonly ConflictDetectionService _conflictDetection;

        public ApprovalsController(ApplicationDbContext context, ConflictDetectionService conflictDetection)
        {
            _context = context;
            _conflictDetection = conflictDetection;
        }

        // GET: api/Approvals
        [HttpGet]
        public async Task<ActionResult<IEnumerable<Approval>>> GetApprovals()
        {
            return await _context.Approvals.ToListAsync();
        }

        // GET: api/Approvals/5
        [HttpGet("{id}")]
        public async Task<ActionResult<Approval>> GetApproval(int id)
        {
            var approval = await _context.Approvals.FindAsync(id);

            if (approval == null)
            {
                return NotFound();
            }

            return approval;
        }

        // PUT: api/Approvals/5
        // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
        [HttpPut("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> PutApproval(int id, Approval approval)
        {
            if (id != approval.Id)
            {
                return BadRequest();
            }

            _context.Entry(approval).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!ApprovalExists(id))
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

        // POST: api/Approvals
        // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
        [HttpPost]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<Approval>> PostApproval(Approval approval)
        {
            var entry = await _context.DailyScheduleEntries
                .Include(s => s.Personnel)
                .FirstOrDefaultAsync(s => s.Id == approval.ScheduleId);

            if (entry == null)
                return NotFound(new { message = "Schedule not found" });

            if (entry.Status != ScheduleStatus.Pending)
                return BadRequest(new { message = "Only Pending entrys can be approved or rejected" });

            // Rejection and change requests both require an explanation
            if ((approval.Decision == ApprovalDecision.Rejected
                    || approval.Decision == ApprovalDecision.ChangesRequested)
                && string.IsNullOrWhiteSpace(approval.Comments))
                return BadRequest(new { message = "Comments are required for rejection or change requests" });

            await using var tx = await _context.Database.BeginTransactionAsync();
            try
            {
                if (approval.Decision == ApprovalDecision.Approved)
                {
                    // Re-check conflicts at approval time to prevent race conditions
                    var conflicts = await _conflictDetection.DetectConflictsAsync(entry);
                    if (conflicts.Any())
                    {
                        await tx.RollbackAsync();
                        return Conflict(new
                        {
                            message = "Cannot approve: entry now conflicts with existing bookings",
                            conflicts = conflicts.Select(c => c.Message + (c.Details != null ? $" ({c.Details})" : ""))
                        });
                    }
                }

                // One approval per entry (unique index on ScheduleId).
                // A resubmitted entry may already have an approval row
                // from a previous round — update it instead of inserting.
                var existing = await _context.Approvals
                    .FirstOrDefaultAsync(a => a.ScheduleId == entry.Id);
                if (existing != null)
                {
                    existing.Decision = approval.Decision;
                    existing.Comments = approval.Comments;
                    existing.DecidedAt = DateTime.UtcNow;
                }
                else
                {
                    approval.ScheduleId = entry.Id;
                    _context.Approvals.Add(approval);
                }
                entry.Status = approval.Decision switch
                {
                    ApprovalDecision.Approved => ScheduleStatus.Approved,
                    ApprovalDecision.ChangesRequested => ScheduleStatus.ChangesRequested,
                    _ => ScheduleStatus.Rejected
                };
                entry.StatusComment = approval.Comments;
                entry.LastUpdatedAt = DateTime.UtcNow;

                _context.AuditLogs.Add(new AuditLog
                {
                    EntityType = "Schedule",
                    EntityId = entry.Id,
                    Action = approval.Decision switch
                    {
                        ApprovalDecision.Approved => "Approved",
                        ApprovalDecision.ChangesRequested => "ChangesRequested",
                        _ => "Rejected"
                    },
                    PerformedBy = User.Identity?.Name ?? "Administrator",
                    Details = approval.Comments,
                    PerformedAt = DateTime.UtcNow
                });

                await _context.SaveChangesAsync();
                await tx.CommitAsync();
            }
            catch
            {
                await tx.RollbackAsync();
                throw;
            }

            return CreatedAtAction("GetApproval", new { id = approval.Id }, approval);
        }

        // DELETE: api/Approvals/5
        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> DeleteApproval(int id)
        {
            var approval = await _context.Approvals.FindAsync(id);
            if (approval == null)
            {
                return NotFound();
            }

            _context.Approvals.Remove(approval);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        private bool ApprovalExists(int id)
        {
            return _context.Approvals.Any(e => e.Id == id);
        }
    }
}
