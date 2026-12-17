namespace MediaScheduler.Api.Models;

public class DailyScheduleEntry
{
    public int Id { get; set; }

    // Serial number (sequential number for display in schedule reports)
    public string? SerialNumber { get; set; }

    // FK to the Ethiopian date container (nullable for existing data)
    public int? ContainerId { get; set; }

    public ScheduleDateContainer? Container { get; set; }

    public int? ProgramId { get; set; }

    public int LocationId { get; set; }

    public DateTime StartTime { get; set; }

    public DateTime EndTime { get; set; }

    public ScheduleStatus Status { get; set; }
        = ScheduleStatus.Pending;

    // Indicates if this is a reserve allocation (placeholder) vs. an actual program assignment
    public bool IsReserve { get; set; } = false;

    // Optional comment left by the owner when submitting or withdrawing
    public string? StatusComment { get; set; }

    // Work content / description of the program
    public string? WorkContent { get; set; }

    // Ethiopian calendar date representation (stored as string, can be converted later)
    public string? EthiopianDate { get; set; }

    // Person who prepared/created this schedule
    public string? PreparedBy { get; set; }

    // Authenticated user who owns this schedule (AspNetUsers.Id)
    public string? OwnerUserId { get; set; }

    public ApplicationUser? Owner { get; set; }

    public DateTime CreatedAt { get; set; }
        = DateTime.UtcNow;

    // Last updated timestamp for tracking changes
    public DateTime LastUpdatedAt { get; set; }
        = DateTime.UtcNow;

    // Program relationship
    public MediaProgram? Program { get; set; } = null!;

    // Location relationship
    public Location? Location { get; set; } = null!;

    // Approval relationship
    public Approval? Approval { get; set; }

    // Assigned reporters and cameramen
    public ICollection<DailyScheduleEntryPersonnel> Personnel { get; set; }
        = new List<DailyScheduleEntryPersonnel>();

    // Role assignment IDs supplied with the schedule save request — not a
    // mapped column; used to atomically replace Personnel on POST/PUT.
    [System.ComponentModel.DataAnnotations.Schema.NotMapped]
    public List<int> PersonnelRoleAssignmentIds { get; set; } = new();

    // History of changes
    public ICollection<DailyScheduleEntryRevision> Revisions { get; set; }
        = new List<DailyScheduleEntryRevision>();
}
