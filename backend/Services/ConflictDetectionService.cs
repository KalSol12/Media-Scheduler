using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;

namespace MediaScheduler.Api.Services;

public class ConflictDetectionService
{
    private readonly ApplicationDbContext _context;

    public ConflictDetectionService(ApplicationDbContext context)
    {
        _context = context;
    }

    public class ConflictInfo
    {
        public string Type { get; set; } = string.Empty;
        public string Message { get; set; } = string.Empty;
        public string ConflictingScheduleId { get; set; } = string.Empty;
        public string? Details { get; set; }
    }

    public async Task<List<ConflictInfo>> DetectConflictsAsync(DailyScheduleEntry entry)
    {
        var conflicts = new List<ConflictInfo>();

        // Define the time interval for conflict detection (existing.Start < requested.End && existing.End > requested.Start)
        var requestedStart = entry.StartTime;
        var requestedEnd = entry.EndTime;

        // Only check against Pending and Approved schedules (Rejected and Withdrawn don't reserve resources)
        var relevantStatuses = new[] { ScheduleStatus.Pending, ScheduleStatus.Approved };

        // 1. Location conflict (reserves don't block locations - only the cameraman)
        var locationConflict = await _context.DailyScheduleEntries
            .Where(s => s.LocationId == entry.LocationId
                && !s.IsReserve // Reserves don't block location conflicts
                && relevantStatuses.Contains(s.Status)
                && s.Id != entry.Id
                && s.StartTime < requestedEnd
                && s.EndTime > requestedStart)
            .Select(s => new ConflictInfo
            {
                Type = "Location",
                Message = $"Location is already booked",
                ConflictingScheduleId = s.Id.ToString(),
                Details = $"Schedule #{s.Id} from {EthiopianCalendar.ToEthiopianClockFromUtc(s.StartTime)} to {EthiopianCalendar.ToEthiopianClockFromUtc(s.EndTime)}"
            })
            .FirstOrDefaultAsync();

        if (locationConflict != null)
            conflicts.Add(locationConflict);

        // 2. Personnel conflicts (Reporter, Cameraman, and cross-role)
        // Get all personnel for the requested schedule (if editing)
        var requestedPersonnelIds = entry.Personnel
            .Select(sp => sp.EmployeeRoleAssignmentId)
            .ToHashSet();

        // Get all personnel assignments for schedules that overlap in time
        var overlappingSchedules = await _context.DailyScheduleEntries
            .Where(s => relevantStatuses.Contains(s.Status)
                && s.Id != entry.Id
                && s.StartTime < requestedEnd
                && s.EndTime > requestedStart)
            .Include(s => s.Personnel)
            .ThenInclude(sp => sp.EmployeeRoleAssignment)
            .ThenInclude(ra => ra.Employee)
            .ToListAsync();

        foreach (var overlappingSchedule in overlappingSchedules)
        {
            foreach (var sp in overlappingSchedule.Personnel)
            {
                var ra = sp.EmployeeRoleAssignment;
                if (ra == null) continue;

                // Check if this assignment conflicts with any requested assignment
                bool isConflict = requestedPersonnelIds.Contains(ra.Id);

                if (isConflict)
                {
                    conflicts.Add(new ConflictInfo
                    {
                        Type = "Personnel",
                        Message = $"Employee already assigned during this time",
                        ConflictingScheduleId = overlappingSchedule.Id.ToString(),
                        Details = $"{ra.Employee?.FullName ?? "Unknown"} ({ra.Role}) is assigned to schedule #{overlappingSchedule.Id} from {EthiopianCalendar.ToEthiopianClockFromUtc(overlappingSchedule.StartTime)} to {EthiopianCalendar.ToEthiopianClockFromUtc(overlappingSchedule.EndTime)}"
                    });
                }
            }
        }

        return conflicts;
    }

    // Checks whether an employee (in any role) is already assigned to an
    // overlapping Pending/Approved schedule. Used when adding SchedulePersonnel.
    public async Task<ConflictInfo?> DetectEmployeeConflictAsync(
        int entryId, int employeeId)
    {
        var entry = await _context.DailyScheduleEntries
            .FirstOrDefaultAsync(s => s.Id == entryId);
        if (entry == null) return null;

        return await DetectEmployeeConflictAsync(entry, employeeId);
    }

    // Same check but takes the entry directly — used when validating
    // personnel before the schedule itself has been saved (entry.Id may be 0).
    public async Task<ConflictInfo?> DetectEmployeeConflictAsync(
        DailyScheduleEntry entry, int employeeId)
    {
        var relevantStatuses = new[] { ScheduleStatus.Pending, ScheduleStatus.Approved };

        var conflict = await (
            from sp in _context.DailyScheduleEntryPersonnel
            join ra in _context.EmployeeRoleAssignments on sp.EmployeeRoleAssignmentId equals ra.Id
            join s in _context.DailyScheduleEntries on sp.DailyScheduleEntryId equals s.Id
            where ra.EmployeeId == employeeId
                && s.Id != entry.Id
                && relevantStatuses.Contains(s.Status)
                && s.StartTime < entry.EndTime
                && s.EndTime > entry.StartTime
            select new ConflictInfo
            {
                Type = "Personnel",
                Message = "Employee is already assigned during this time",
                ConflictingScheduleId = s.Id.ToString(),
                Details = $"Schedule #{s.Id} from {EthiopianCalendar.ToEthiopianClockFromUtc(s.StartTime)} to {EthiopianCalendar.ToEthiopianClockFromUtc(s.EndTime)}"
            }).FirstOrDefaultAsync();

        return conflict;
    }

    // Checks if an employee has an existing reserve allocation at the given time
    // Used when creating a program to convert reserves to programs
    public async Task<DailyScheduleEntry?> FindEmployeeReserveAsync(
        int employeeId, DateTime startTime, DateTime endTime)
    {
        return await _context.DailyScheduleEntries
            .Where(s => s.IsReserve
                && s.Status == ScheduleStatus.Pending
                && s.StartTime < endTime
                && s.EndTime > startTime
                && s.Personnel.Any(sp =>
                    sp.EmployeeRoleAssignment != null
                    && sp.EmployeeRoleAssignment.EmployeeId == employeeId
                    && sp.EmployeeRoleAssignment.Role == PersonnelRole.Cameraman))
            .Include(s => s.Personnel)
            .FirstOrDefaultAsync();
    }

    // Whether an employee (in any role) is free during the requested window —
    // i.e. not already assigned to an overlapping Pending/Approved schedule.
    // Used to surface available reserved cameramen for a program.
    public async Task<bool> IsEmployeeAvailableAsync(
        int employeeId,
        DateTime startTime,
        DateTime endTime,
        int? excludeEntryId = null)
    {
        var relevantStatuses = new[] { ScheduleStatus.Pending, ScheduleStatus.Approved };

        var busy = await (
            from sp in _context.DailyScheduleEntryPersonnel
            join ra in _context.EmployeeRoleAssignments on sp.EmployeeRoleAssignmentId equals ra.Id
            join s in _context.DailyScheduleEntries on sp.DailyScheduleEntryId equals s.Id
            where ra.EmployeeId == employeeId
                && (excludeEntryId == null || s.Id != excludeEntryId)
                && relevantStatuses.Contains(s.Status)
                && s.StartTime < endTime
                && s.EndTime > startTime
            select s.Id).AnyAsync();

        return !busy;
    }
}
