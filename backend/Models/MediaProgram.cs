namespace MediaScheduler.Api.Models;

public class MediaProgram
{
    public int Id { get; set; }

    public string Title { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;

    public string ProgramType { get; set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; set; }
        = DateTimeOffset.UtcNow;

    public ICollection<DailyScheduleEntry> DailyScheduleEntries { get; set; }
        = new List<DailyScheduleEntry>();
}