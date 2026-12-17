using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using System.Security.Claims;
using System.Linq;

namespace MediaScheduler.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class SchedulesController : ControllerBase
{
    private readonly ApplicationDbContext _context;
    private readonly ConflictDetectionService _conflictDetection;
    private readonly CameramanReservationService _cameramanReservations;
    private readonly UserManager<ApplicationUser> _userManager;
    private int? _crewEmployeeId;
    private IReadOnlyCollection<PersonnelRole> _crewWorkRoles
        = Array.Empty<PersonnelRole>();
    private bool _crewResolved;

    public SchedulesController(
        ApplicationDbContext context,
        ConflictDetectionService conflictDetection,
        CameramanReservationService cameramanReservations,
        UserManager<ApplicationUser> userManager)
    {
        _context = context;
        _conflictDetection = conflictDetection;
        _cameramanReservations = cameramanReservations;
        _userManager = userManager;
    }

    private string Actor => User.Identity?.Name ?? "System";

    private string? CurrentUserId =>
        User.FindFirstValue(ClaimTypes.NameIdentifier);

    private bool IsAdmin => User.IsInRole("Admin");

    // Manager and AssistantManager can view everything but change nothing.
    private bool IsManagerViewOnly =>
        !IsAdmin
        && (User.IsInRole("Manager") || User.IsInRole("AssistantManager"));

    private async Task<bool> IsViewOnlyAsync()
    {
        if (IsAdmin) return false;
        if (IsManagerViewOnly) return true;
        return await CrewEmployeeIdAsync() != null;
    }

    // Users whose linked Employee record holds an active Cameraman or
    // Director assignment only see schedules they are assigned to.
    // Returns the restricting EmployeeId, or null when unrestricted.
    private async Task<int?> CrewEmployeeIdAsync()
    {
        if (_crewResolved) return _crewEmployeeId;
        _crewResolved = true;
        var userId = CurrentUserId;
        if (userId == null) return null;
        var user = await _userManager.FindByIdAsync(userId);
        if (user?.EmployeeId == null) return null;
        var workRoles = await _context.EmployeeRoleAssignments
            .Where(r =>
                r.EmployeeId == user.EmployeeId.Value
                && r.IsActive
                && (r.Role == PersonnelRole.Cameraman
                    || r.Role == PersonnelRole.Director))
            .Select(r => r.Role)
            .ToListAsync();
        if (!ScheduleVisibilityPolicy.HasCrewReadOnlyRole(workRoles))
            return null;

        _crewWorkRoles = workRoles;
        _crewEmployeeId = user.EmployeeId;
        return _crewEmployeeId;
    }

    // Reservations are visible in full to admins and reporters, to an employee
    // with an active Cameraman role assignment for their own rows only, and to
    // nobody else.
    private async Task<CameramanReservationVisibility> ReservationVisibilityAsync()
    {
        if (IsAdmin) return CameramanReservationVisibility.All;
        var userId = CurrentUserId;
        var employeeId = userId == null
            ? null
            : (await _userManager.FindByIdAsync(userId))?.EmployeeId;
        return await CameramanReservationVisibilityPolicy.ResolveAsync(
            _context, employeeId, IsAdmin);
    }

    private async Task<IQueryable<DailyScheduleEntry>> VisibleEntriesAsync()
    {
        var userId = CurrentUserId;
        // Filter out Draft schedules that aren't owned by the current user
        // This applies to everyone including admin
        var query = _context.DailyScheduleEntries
            .Where(s => s.Status != ScheduleStatus.Draft || s.OwnerUserId == userId);
        if (IsAdmin || IsManagerViewOnly) return query;
        var employeeId = await CrewEmployeeIdAsync();
        if (employeeId == null) return query;
        return ScheduleVisibilityPolicy.AssignedToCrew(
            query,
            employeeId.Value,
            _crewWorkRoles);
    }

    // Only the owner (or an admin) may modify a entry, and only while it is
    // still a Draft. Submitted/approved/rejected schedules are read-only.
    private static bool IsOwnerOrAdmin(DailyScheduleEntry s, string? userId, bool isAdmin)
        => s.OwnerUserId == userId || isAdmin;

    private void LogAudit(int entryId, string action, string? details = null)
        => _context.AuditLogs.Add(new AuditLog
        {
            EntityType = "Schedule",
            EntityId = entryId,
            Action = action,
            PerformedBy = Actor,
            Details = details,
            PerformedAt = DateTime.UtcNow
        });

    // Records, on the reservation itself, that a reserved cameraman has been
    // pulled into a program. The reservation row is never removed — this audit
    // trail preserves the assignment (and any later replacement) history.
    private async Task LogReservedCameramanAssignmentsAsync(
        DailyScheduleEntry entry, IEnumerable<int> roleAssignmentIds)
    {
        var raIds = roleAssignmentIds.Distinct().ToList();
        if (raIds.Count == 0) return;

        var (ecY, ecM, ecD) = EthiopianCalendar.ToEthiopic(entry.StartTime.AddHours(3));
        var reserved = await _context.CameramanReservations
            .Include(r => r.EmployeeRoleAssignment)
            .ThenInclude(ra => ra!.Employee)
            .Where(r => r.Status == ReservationStatus.Active
                && r.EcYear == ecY && r.EcMonth == ecM && r.EcDay == ecD
                && raIds.Contains(r.EmployeeRoleAssignmentId))
            .ToListAsync();

        foreach (var r in reserved)
        {
            _context.AuditLogs.Add(new AuditLog
            {
                EntityType = "CameramanReservation",
                EntityId = r.Id,
                Action = "AssignedToSchedule",
                PerformedBy = Actor,
                Details = $"{r.EmployeeRoleAssignment?.Employee?.FullName} assigned to schedule #{entry.Id}",
                PerformedAt = DateTime.UtcNow
            });
        }
    }

    // Validates the PersonnelRoleAssignmentIds supplied with a schedule save
    // and returns the personnel rows to persist — all-or-nothing: any invalid
    // or conflicting assignment rejects the whole save.
    private async Task<(List<DailyScheduleEntryPersonnel>? Personnel, ActionResult? Error)>
        ResolvePersonnelAsync(DailyScheduleEntry entry)
    {
        var raIds = entry.PersonnelRoleAssignmentIds.Distinct().ToList();
        if (raIds.Count == 0)
            return (new List<DailyScheduleEntryPersonnel>(), null);

        var ras = await _context.EmployeeRoleAssignments
            .Include(r => r.Employee)
            .Where(r => raIds.Contains(r.Id))
            .ToListAsync();

        var errors = new List<string>();
        var conflictedEmployeeIds = new HashSet<int>();
        var checkedEmployeeIds = new HashSet<int>();
        var personnel = new List<DailyScheduleEntryPersonnel>();

        foreach (var raId in raIds)
        {
            var ra = ras.FirstOrDefault(r => r.Id == raId);
            if (ra == null)
            {
                errors.Add($"Invalid role assignment #{raId}");
                continue;
            }
            if (!ra.IsActive)
            {
                errors.Add($"The {ra.Role} role assignment is deactivated");
                continue;
            }
            if (ra.Employee == null || !ra.Employee.IsActive)
            {
                errors.Add("This employee is inactive");
                continue;
            }
            // Employees may only self-assign the Reporter role; cameramen and
            // directors are assigned by administrators (mirrors
            // SchedulePersonnelController).
            if ((ra.Role == PersonnelRole.Cameraman
                    || ra.Role == PersonnelRole.Director)
                && !IsAdmin)
            {
                errors.Add("Only admins can assign cameramen or directors");
                continue;
            }

            // An employee conflicts in ANY role — check once per employee.
            if (checkedEmployeeIds.Add(ra.EmployeeId))
            {
                var conflict = await _conflictDetection
                    .DetectEmployeeConflictAsync(entry, ra.EmployeeId);
                if (conflict != null)
                {
                    conflictedEmployeeIds.Add(ra.EmployeeId);
                    errors.Add(
                        $"{ra.Employee.FullName}: {conflict.Details ?? conflict.Message}");
                }
            }
            if (conflictedEmployeeIds.Contains(ra.EmployeeId))
                continue;

            personnel.Add(new DailyScheduleEntryPersonnel
            {
                EmployeeRoleAssignmentId = raId
            });
        }

        if (errors.Count > 0)
            return (null, BadRequest(new
            {
                errors = new { conflicts = errors }
            }));

        return (personnel, null);
    }

    private IQueryable<ScheduleDto> ProjectToDto(
        IQueryable<DailyScheduleEntry> source)
        => source.Select(s => new ScheduleDto
        {
            Id = s.Id,
            ProgramId = s.ProgramId,
            ProgramTitle = s.ProgramId.HasValue && s.Program != null ? s.Program.Title : null,
            LocationId = s.LocationId,
            LocationName = s.Location != null ? s.Location.LocationName : null,
            StartTime = s.StartTime,
            EndTime = s.EndTime,
            Status = s.Status,
            IsReserve = s.IsReserve,
            StatusComment = s.StatusComment,
            WorkContent = s.WorkContent,
            EthiopianDate = EthiopianCalendar.ToEthiopianDate(s.StartTime),
            EthiopianTime = EthiopianCalendar.ToEthiopianClockFromUtc(s.StartTime),
            PreparedBy = s.PreparedBy,
            OwnerUserId = s.OwnerUserId,
            CreatedAt = s.CreatedAt,
            LastUpdatedAt = s.LastUpdatedAt,
            Approval = s.Approval == null
                ? null
                : new ApprovalDto
                {
                    Id = s.Approval.Id,
                    ScheduleId = s.Approval.ScheduleId,
                    Decision = s.Approval.Decision,
                    Comments = s.Approval.Comments,
                    DecidedAt = s.Approval.DecidedAt
                },
            Personnel = s.Personnel.Select(sp => new SchedulePersonnelDto
            {
                Id = sp.Id,
                ScheduleId = sp.DailyScheduleEntryId,
                EmployeeRoleAssignmentId = sp.EmployeeRoleAssignmentId,
                EmployeeId = sp.EmployeeRoleAssignment != null
                    ? sp.EmployeeRoleAssignment.EmployeeId
                    : 0,
                Role = sp.EmployeeRoleAssignment != null
                    ? sp.EmployeeRoleAssignment.Role
                    : null,
                EmployeeName = sp.EmployeeRoleAssignment != null
                    && sp.EmployeeRoleAssignment.Employee != null
                        ? sp.EmployeeRoleAssignment.Employee.FullName
                        : null
            }).ToList()
        });

    // GET: api/schedules
    // Crew members with Cameraman/Director work roles only see entries they
    // are assigned to. Other authenticated users can view all schedules.
    [HttpGet]
    public async Task<ActionResult<IEnumerable<ScheduleDto>>> GetSchedules()
        => Ok(await ProjectToDto(await VisibleEntriesAsync()).ToListAsync());

    // GET: api/schedules/my — schedules created by the current user, limited
    // to crew-visible entries when the current user has a crew work role.
    [HttpGet("my")]
    public async Task<ActionResult<IEnumerable<ScheduleDto>>> GetMySchedules()
    {
        var userId = CurrentUserId;
        if (userId == null) return Unauthorized();
        var visibleEntries = await VisibleEntriesAsync();
        return Ok(await ProjectToDto(visibleEntries
                .Where(s => s.OwnerUserId == userId))
            .ToListAsync());
    }

    // GET: api/schedules/5
    [HttpGet("{id}")]
    public async Task<ActionResult<ScheduleDto>> GetSchedule(int id)
    {
        var entry = await ProjectToDto(await VisibleEntriesAsync())
            .FirstOrDefaultAsync(s => s.Id == id);
        if (entry == null) return NotFound();
        return Ok(entry);
    }

    // POST: api/schedules
    [HttpPost]
    public async Task<ActionResult<ScheduleDto>> CreateSchedule(DailyScheduleEntry entry)
    {
        if (await IsViewOnlyAsync()) return Forbid();

        // Conflict detection before save
        var conflicts = await _conflictDetection.DetectConflictsAsync(entry);
        if (conflicts.Any())
        {
            return BadRequest(new
            {
                errors = new
                {
                    conflicts = conflicts.Select(c => c.Message + (c.Details != null ? $" ({c.Details})" : ""))
                }
            });
        }

        // Ownership comes from server-side claims, never the request body.
        // New schedules always start as Draft and go through submit/approval.
        entry.OwnerUserId = CurrentUserId;
        entry.Status = ScheduleStatus.Draft;
        if (string.IsNullOrWhiteSpace(entry.PreparedBy))
            entry.PreparedBy = Actor;

        // Ethiopian date is always derived server-side from the UTC StartTime —
        // the client-supplied label is not trusted.
        entry.EthiopianDate = EthiopianCalendar.ToEthiopianDate(entry.StartTime);

        // A closed date container rejects new entry creation. Existing
        // entries on that date are unaffected.
        var (ecY, ecM, ecD) =
            EthiopianCalendar.ToEthiopic(entry.StartTime.AddHours(3));
        var container = await _context.ScheduleDateContainers
            .FirstOrDefaultAsync(c =>
                c.EcYear == ecY && c.EcMonth == ecM && c.EcDay == ecD);
        if (container?.IsClosed == true)
            return BadRequest(new
            {
                message = "This date is closed for new schedules"
            });

        // Link the entry to its date container (create the container if the
        // date has never been used before)
        if (container == null)
        {
            container = new ScheduleDateContainer
            {
                EcYear = ecY,
                EcMonth = ecM,
                EcDay = ecD
            };
            _context.ScheduleDateContainers.Add(container);
            await _context.SaveChangesAsync();
        }
        entry.ContainerId = container.Id;

        // Validate and attach personnel atomically — a bad assignment rejects
        // the whole save before anything is written.
        var (newPersonnel, personnelError) = await ResolvePersonnelAsync(entry);
        if (newPersonnel == null) return personnelError!;
        foreach (var p in newPersonnel)
            entry.Personnel.Add(p);

        // Check if any cameraman has an existing reserve at this time
        // If so, convert the reserve to a program instead of creating a new entry
        var roleAssignmentIds = newPersonnel.Select(p => p.EmployeeRoleAssignmentId).ToHashSet();
        var roleAssignments = await _context.EmployeeRoleAssignments
            .Where(ra => roleAssignmentIds.Contains(ra.Id))
            .Include(ra => ra.Employee)
            .ToListAsync();

        var cameramanIds = roleAssignments
            .Where(ra => ra.Role == PersonnelRole.Cameraman)
            .Select(ra => ra.EmployeeId)
            .ToHashSet();

        DailyScheduleEntry? existingReserve = null;
        foreach (var cameramanId in cameramanIds)
        {
            var reserve = await _conflictDetection.FindEmployeeReserveAsync(
                cameramanId, entry.StartTime, entry.EndTime);
            if (reserve != null)
            {
                existingReserve = reserve;
                break;
            }
        }

        if (existingReserve != null)
        {
            // Convert the reserve to a program
            existingReserve.IsReserve = false;
            existingReserve.ProgramId = entry.ProgramId;
            existingReserve.LocationId = entry.LocationId;
            existingReserve.StartTime = entry.StartTime;
            existingReserve.EndTime = entry.EndTime;
            existingReserve.WorkContent = entry.WorkContent;
            existingReserve.PreparedBy = entry.PreparedBy;
            existingReserve.EthiopianDate = EthiopianCalendar.ToEthiopianDate(entry.StartTime);
            existingReserve.LastUpdatedAt = DateTime.UtcNow;

            // Replace personnel
            existingReserve.Personnel.Clear();
            foreach (var p in newPersonnel)
                existingReserve.Personnel.Add(p);

            await _context.SaveChangesAsync();
            LogAudit(existingReserve.Id, "Converted Reserve to Program",
                $"ProgramId={entry.ProgramId}, LocationId={entry.LocationId}");
            await LogReservedCameramanAssignmentsAsync(existingReserve, roleAssignmentIds);
            await _context.SaveChangesAsync();

            var convertedDto = await ProjectToDto(_context.DailyScheduleEntries
                    .Where(s => s.Id == existingReserve.Id))
                .FirstAsync(s => s.Id == existingReserve.Id);
            return CreatedAtAction(nameof(GetSchedule), new { id = existingReserve.Id }, convertedDto);
        }

        // No existing reserve, create new program entry
        _context.DailyScheduleEntries.Add(entry);
        await _context.SaveChangesAsync();
        LogAudit(entry.Id, "Created",
            $"ProgramId={entry.ProgramId ?? 0}, LocationId={entry.LocationId}");
        await _context.SaveChangesAsync();

        var dto = await ProjectToDto(_context.DailyScheduleEntries
                .Where(s => s.Id == entry.Id))
            .FirstAsync(s => s.Id == entry.Id);
        return CreatedAtAction(nameof(GetSchedule), new { id = entry.Id }, dto);
    }

    // PUT: api/schedules/5
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateSchedule(int id, DailyScheduleEntry entry)
    {
        if (id != entry.Id) return BadRequest();
        if (await IsViewOnlyAsync()) return Forbid();

        var existing = await _context.DailyScheduleEntries.FindAsync(id);
        if (existing == null) return NotFound();

        // Only Draft, ChangesRequested, Pending, or (for admins) Approved schedules can be edited.
        // Non-admins can only edit Draft, ChangesRequested, or Pending schedules they own.
        // Admins can also edit Approved schedules without resetting status.
        if (existing.Status == ScheduleStatus.Approved && !IsAdmin)
            return BadRequest(new { message = "Only Draft, ChangesRequested, or Pending schedules can be edited" });
        if (existing.Status != ScheduleStatus.Draft
            && existing.Status != ScheduleStatus.ChangesRequested
            && existing.Status != ScheduleStatus.Pending
            && existing.Status != ScheduleStatus.Approved)
            return BadRequest(new { message = "Only Draft, ChangesRequested, Pending, or Approved schedules can be edited" });
        if (!IsOwnerOrAdmin(existing, CurrentUserId, IsAdmin))
            return Forbid();

        // Conflict detection before update
        var conflicts = await _conflictDetection.DetectConflictsAsync(entry);
        if (conflicts.Any())
        {
            return BadRequest(new
            {
                errors = new
                {
                    conflicts = conflicts.Select(c => c.Message + (c.Details != null ? $" ({c.Details})" : ""))
                }
            });
        }

        // Ethiopian date is always derived server-side from StartTime — the
        // client-supplied label is not trusted.
        var newEthiopianDate = EthiopianCalendar.ToEthiopianDate(entry.StartTime);

        // Relink the entry to the container for its (possibly new) EC date.
        // A closed container rejects moving an entry onto that date; editing
        // an entry that already lives on a closed date stays allowed.
        var (ecY, ecM, ecD) =
            EthiopianCalendar.ToEthiopic(entry.StartTime.AddHours(3));
        var (oldY, oldM, oldD) =
            EthiopianCalendar.ToEthiopic(existing.StartTime.AddHours(3));
        var dateChanged = ecY != oldY || ecM != oldM || ecD != oldD;

        var container = await _context.ScheduleDateContainers
            .FirstOrDefaultAsync(c =>
                c.EcYear == ecY && c.EcMonth == ecM && c.EcDay == ecD);
        if (container?.IsClosed == true && dateChanged)
            return BadRequest(new
            {
                message = "This date is closed for new schedules"
            });
        if (container == null)
        {
            container = new ScheduleDateContainer
            {
                EcYear = ecY,
                EcMonth = ecM,
                EcDay = ecD
            };
            _context.ScheduleDateContainers.Add(container);
            await _context.SaveChangesAsync();
        }

        // Validate requested personnel up-front — any invalid/conflicting
        // assignment rejects the whole update before anything is written.
        var (newPersonnel, personnelError) = await ResolvePersonnelAsync(entry);
        if (newPersonnel == null) return personnelError!;

        // Replace personnel rows in the same SaveChanges as the entry update.
        // Non-admins cannot touch cameraman/director assignments (admin
        // review-stage assignments are preserved); admins replace the full set.
        var existingPersonnel = await _context.DailyScheduleEntryPersonnel
            .Include(sp => sp.EmployeeRoleAssignment)
            .Where(sp => sp.DailyScheduleEntryId == id)
            .ToListAsync();
        foreach (var sp in existingPersonnel)
        {
            var keepAdminAssigned = !IsAdmin
                && (sp.EmployeeRoleAssignment?.Role == PersonnelRole.Cameraman
                    || sp.EmployeeRoleAssignment?.Role == PersonnelRole.Director);
            if (!keepAdminAssigned)
                _context.DailyScheduleEntryPersonnel.Remove(sp);
        }
        foreach (var p in newPersonnel)
        {
            p.DailyScheduleEntryId = id;
            _context.DailyScheduleEntryPersonnel.Add(p);
        }

        // Convert reserve to program if a program is being assigned
        bool wasReserve = existing.IsReserve;
        if (wasReserve && entry.ProgramId.HasValue)
        {
            existing.IsReserve = false;
            LogAudit(id, "Converted Reserve to Program",
                $"ProgramId={entry.ProgramId}, LocationId={entry.LocationId}");
        }

        // Record a revision capturing previous and new field values
        _context.DailyScheduleEntryRevisions.Add(new DailyScheduleEntryRevision
        {
            DailyScheduleEntryId = id,
            PreviousSerialNumber = existing.SerialNumber,
            PreviousProgramId = existing.ProgramId,
            PreviousLocationId = existing.LocationId,
            PreviousStartTime = existing.StartTime,
            PreviousEndTime = existing.EndTime,
            PreviousStatus = (int)existing.Status,
            PreviousWorkContent = existing.WorkContent,
            PreviousEthiopianDate = existing.EthiopianDate,
            PreviousPreparedBy = existing.PreparedBy,
            NewSerialNumber = entry.SerialNumber,
            NewProgramId = entry.ProgramId,
            NewLocationId = entry.LocationId,
            NewStartTime = entry.StartTime,
            NewEndTime = entry.EndTime,
            NewStatus = (int)existing.Status,
            NewWorkContent = entry.WorkContent,
            NewEthiopianDate = newEthiopianDate,
            NewPreparedBy = entry.PreparedBy,
            ChangedBy = Actor,
            ChangedAt = DateTime.UtcNow
        });

        // Apply editable fields onto the tracked entity (avoids tracking a
        // second instance with the same key and preserves CreatedAt).
        existing.SerialNumber = string.IsNullOrWhiteSpace(entry.SerialNumber)
            ? existing.SerialNumber
            : entry.SerialNumber;
        existing.ProgramId = entry.ProgramId;
        existing.LocationId = entry.LocationId;
        existing.StartTime = entry.StartTime;
        existing.EndTime = entry.EndTime;
        // Status is never changed through PUT — use submit/withdraw/approval
        existing.WorkContent = entry.WorkContent;
        existing.EthiopianDate = newEthiopianDate;
        existing.ContainerId = container.Id;
        existing.PreparedBy = entry.PreparedBy;
        existing.LastUpdatedAt = DateTime.UtcNow;
        LogAudit(id, "Updated");
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // POST: api/schedules/5/submit  (Draft -> Pending)
    // Optional body: { "comment": "..." } — a note to the approver.
    [HttpPost("{id}/submit")]
    public async Task<IActionResult> SubmitSchedule(int id, [FromBody] StatusCommentRequest? request)
    {
        if (await IsViewOnlyAsync()) return Forbid();
        var entry = await _context.DailyScheduleEntries
            .Include(s => s.Personnel)
            .FirstOrDefaultAsync(s => s.Id == id);
        if (entry == null) return NotFound();
        if (!IsOwnerOrAdmin(entry, CurrentUserId, IsAdmin))
            return Forbid();
        if (entry.Status != ScheduleStatus.Draft
            && entry.Status != ScheduleStatus.Rejected
            && entry.Status != ScheduleStatus.ChangesRequested)
            return BadRequest(new { message = "Only Draft, Rejected, or ChangesRequested schedules can be submitted" });

        var conflicts = await _conflictDetection.DetectConflictsAsync(entry);
        if (conflicts.Any())
        {
            return BadRequest(new
            {
                errors = new
                {
                    conflicts = conflicts.Select(c => c.Message + (c.Details != null ? $" ({c.Details})" : ""))
                }
            });
        }

        entry.Status = ScheduleStatus.Pending;
        entry.StatusComment = request?.Comment;
        entry.LastUpdatedAt = DateTime.UtcNow;
        LogAudit(id, "Submitted",
            $"Status: {ScheduleStatus.Draft}/{ScheduleStatus.Rejected} -> Pending"
            + (string.IsNullOrWhiteSpace(request?.Comment) ? "" : $" | Note: {request.Comment}"));
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // POST: api/schedules/5/withdraw  (Pending/Draft -> Withdrawn)
    // Optional body: { "comment": "..." } — reason for withdrawal.
    [HttpPost("{id}/withdraw")]
    public async Task<IActionResult> WithdrawSchedule(int id, [FromBody] StatusCommentRequest? request)
    {
        if (await IsViewOnlyAsync()) return Forbid();
        var entry = await _context.DailyScheduleEntries.FindAsync(id);
        if (entry == null) return NotFound();
        if (!IsOwnerOrAdmin(entry, CurrentUserId, IsAdmin))
            return Forbid();
        if (entry.Status != ScheduleStatus.Draft
            && entry.Status != ScheduleStatus.Pending
            && entry.Status != ScheduleStatus.ChangesRequested)
            return BadRequest(new { message = "Only Draft, Pending, or ChangesRequested schedules can be withdrawn" });

        entry.Status = ScheduleStatus.Withdrawn;
        entry.StatusComment = request?.Comment;
        entry.LastUpdatedAt = DateTime.UtcNow;
        LogAudit(id, "Withdrawn",
            string.IsNullOrWhiteSpace(request?.Comment) ? null : $"Reason: {request.Comment}");
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // DELETE: api/schedules/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteSchedule(int id)
    {
        if (await IsViewOnlyAsync()) return Forbid();
        var entry = await _context.DailyScheduleEntries.FindAsync(id);
        if (entry == null) return NotFound();
        // Allow owner to delete Pending, Draft, or ChangesRequested
        // Admin can delete any status
        if (!IsAdmin)
        {
           if (entry.Status != ScheduleStatus.Draft
    && entry.Status != ScheduleStatus.ChangesRequested
    && entry.Status != ScheduleStatus.Pending
    && entry.Status != ScheduleStatus.Withdrawn)
    return BadRequest(new { message = "Only Draft, ChangesRequested, Pending, or Withdrawn schedules can be deleted" });
        }
        if (!IsOwnerOrAdmin(entry, CurrentUserId, IsAdmin))
            return Forbid();
        LogAudit(id, "Deleted",
            $"ProgramId={entry.ProgramId}, Status={entry.Status}");
        _context.DailyScheduleEntries.Remove(entry);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // ------------------------------------------------------------------
    // Date containers — one per Ethiopian calendar day
    // ------------------------------------------------------------------

    private static bool IsValidEcDate(int year, int month, int day)
        => month >= 1 && month <= 13
            && day >= 1
            && day <= EthiopianCalendar.DaysInMonth(year, month);

    // GET: api/schedules/date/2019/4/1 — container state + entries for that EC date
    [HttpGet("date/{year}/{month}/{day}")]
    public async Task<IActionResult> GetByDate(int year, int month, int day)
    {
        if (!IsValidEcDate(year, month, day))
            return BadRequest(new { message = "Invalid Ethiopian date" });

        var container = await _context.ScheduleDateContainers
            .FirstOrDefaultAsync(c =>
                c.EcYear == year && c.EcMonth == month && c.EcDay == day);

        // Filter to the EC date by the computed EthiopianDate (includes fallback from StartTime)
        var dateLabel = $"{day:D2}/{month:D2}/{year}";
        var all = await ProjectToDto(await VisibleEntriesAsync()).ToListAsync();
        var dayEntries = all
            .Where(s => s.EthiopianDate == dateLabel)
            .OrderBy(s => s.StartTime)
            .ToList();

        // Whole-day cameraman reservations for this date, distinct from the
        // program entries above (a reservation is never a program). Visibility
        // is restricted: admins see all, an employee holding a Cameraman role
        // assignment sees only their own, everyone else sees none.
        var reservationVisibility = await ReservationVisibilityAsync();
        var reservations = reservationVisibility.CanView
            ? await _cameramanReservations.GetDayReservationsAsync(
                year, month, day,
                restrictToEmployeeId: reservationVisibility.RestrictToEmployeeId)
            : new List<CameramanReservationDto>();

        return Ok(new
        {
            container = container == null
                ? null
                : new
                {
                    container.Id,
                    container.EcYear,
                    container.EcMonth,
                    container.EcDay,
                    container.IsClosed,
                    container.ClosedAtUtc,
                    container.ClosedBy
                },
            entries = dayEntries,
            reservations
        });
    }

    // POST: api/schedules/date/2019/4/1/close — admin only
    [HttpPost("date/{year}/{month}/{day}/close")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CloseDate(int year, int month, int day)
        => await SetContainerClosed(year, month, day, true);

    // POST: api/schedules/date/2019/4/1/reopen — admin only
    [HttpPost("date/{year}/{month}/{day}/reopen")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ReopenDate(int year, int month, int day)
        => await SetContainerClosed(year, month, day, false);

    private async Task<IActionResult> SetContainerClosed(
        int year, int month, int day, bool closed)
    {
        if (!IsValidEcDate(year, month, day))
            return BadRequest(new { message = "Invalid Ethiopian date" });

        var container = await _context.ScheduleDateContainers
            .FirstOrDefaultAsync(c =>
                c.EcYear == year && c.EcMonth == month && c.EcDay == day);
        if (container == null)
        {
            container = new ScheduleDateContainer
            {
                EcYear = year,
                EcMonth = month,
                EcDay = day
            };
            _context.ScheduleDateContainers.Add(container);
        }

        container.IsClosed = closed;
        container.ClosedAtUtc = closed ? DateTime.UtcNow : null;
        container.ClosedBy = closed ? Actor : null;

        _context.AuditLogs.Add(new AuditLog
        {
            EntityType = "ScheduleDateContainer",
            EntityId = container.Id,
            Action = closed ? "Closed" : "Reopened",
            PerformedBy = Actor,
            Details = $"EC {day:D2}/{month:D2}/{year}",
            PerformedAt = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();
        return Ok(new
        {
            container.Id,
            container.EcYear,
            container.EcMonth,
            container.EcDay,
            container.IsClosed,
            container.ClosedAtUtc,
            container.ClosedBy
        });
    }

    // POST: api/schedules/fix-ethiopian-dates — admin only, one-time fix
    // Recomputes EthiopianDate for all schedules to correct timezone issues
    [HttpPost("fix-ethiopian-dates")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> FixEthiopianDates()
    {
        var schedules = await _context.DailyScheduleEntries.ToListAsync();

        int updated = 0;
        foreach (var schedule in schedules)
        {
            var computedDate = EthiopianCalendar.ToEthiopianDate(schedule.StartTime);
            if (schedule.EthiopianDate != computedDate)
            {
                schedule.EthiopianDate = computedDate;
                schedule.LastUpdatedAt = DateTime.UtcNow;
                updated++;
            }
        }

        if (updated > 0)
        {
            await _context.SaveChangesAsync();
            _context.AuditLogs.Add(new AuditLog
            {
                EntityType = "System",
                EntityId = 0,
                Action = "FixEthiopianDates",
                PerformedBy = Actor,
                Details = $"Updated EthiopianDate for {updated} schedules",
                PerformedAt = DateTime.UtcNow
            });
            await _context.SaveChangesAsync();
        }

        return Ok(new { message = $"Updated EthiopianDate for {updated} schedules." });
    }
}
