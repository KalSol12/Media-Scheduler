namespace MediaScheduler.Api.Models;

public class Approval
{
    public int Id { get; set; }

    // FK to DailyScheduleEntries.Id (column name stays ScheduleId for
    // backward compatibility with the API and existing data)
    public int ScheduleId { get; set; }

    public ApprovalDecision Decision { get; set; }

    public string Comments { get; set; } = string.Empty;

    public DateTime DecidedAt { get; set; }
        = DateTime.UtcNow;

    public DailyScheduleEntry? DailyScheduleEntry { get; set; }
}
