namespace MediaScheduler.Api.Models;

/// <summary>
/// Organizational container for one Ethiopian calendar day. Holds one or more
/// DailyScheduleEntry records. The container state (open/closed) controls whether
/// new entries can be created for that EC date.
/// </summary>
public class ScheduleDateContainer
{
    public int Id { get; set; }
    public int EcYear { get; set; }
    public int EcMonth { get; set; }
    public int EcDay { get; set; }
    public bool IsClosed { get; set; }
    public DateTime? ClosedAtUtc { get; set; }
    public string? ClosedBy { get; set; }

    // Child entries for this date
    public ICollection<DailyScheduleEntry> Entries { get; set; }
        = new List<DailyScheduleEntry>();
}
