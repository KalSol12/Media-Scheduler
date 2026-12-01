using System.ComponentModel.DataAnnotations.Schema;

namespace MediaScheduler.Api.Models;

public class DailyScheduleEntryRevision
{
    public int Id { get; set; }

    public int DailyScheduleEntryId { get; set; }

    // API compatibility: the JSON field is still "scheduleId"
    [NotMapped]
    public int ScheduleId
    {
        get => DailyScheduleEntryId;
        set => DailyScheduleEntryId = value;
    }

    // Previous values (snapshot before change)
    public string? PreviousSerialNumber { get; set; }
    public int? PreviousProgramId { get; set; }
    public int? PreviousLocationId { get; set; }
    public DateTime? PreviousStartTime { get; set; }
    public DateTime? PreviousEndTime { get; set; }
    public int? PreviousStatus { get; set; }
    public string? PreviousWorkContent { get; set; }
    public string? PreviousEthiopianDate { get; set; }
    public string? PreviousPreparedBy { get; set; }

    // New values (snapshot after change)
    public string? NewSerialNumber { get; set; }
    public int? NewProgramId { get; set; }
    public int? NewLocationId { get; set; }
    public DateTime? NewStartTime { get; set; }
    public DateTime? NewEndTime { get; set; }
    public int? NewStatus { get; set; }
    public string? NewWorkContent { get; set; }
    public string? NewEthiopianDate { get; set; }
    public string? NewPreparedBy { get; set; }

    // Who made the change
    public string ChangedBy { get; set; } = string.Empty;

    // Reason for the change
    public string? ChangeReason { get; set; }

    // When the change was made
    public DateTime ChangedAt { get; set; } = DateTime.UtcNow;

    // Relationship to the schedule entry
    public DailyScheduleEntry DailyScheduleEntry { get; set; } = null!;
}
