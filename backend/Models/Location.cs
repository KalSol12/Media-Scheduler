namespace MediaScheduler.Api.Models;

public class Location
{
    public int Id { get; set; }

    public string LocationName { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;

    public ICollection<DailyScheduleEntry> DailyScheduleEntries { get; set; }
        = new List<DailyScheduleEntry>();
}