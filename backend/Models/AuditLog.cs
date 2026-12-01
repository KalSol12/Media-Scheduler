namespace MediaScheduler.Api.Models;

public class AuditLog
{
    public int Id { get; set; }

    // The entity type being audited (Schedule, Employee, etc.)
    public string EntityType { get; set; } = string.Empty;

    // The ID of the entity being audited
    public int EntityId { get; set; }

    // The action performed (Created, Updated, Deleted, Approved, Rejected, etc.)
    public string Action { get; set; } = string.Empty;

    // Who performed the action
    public string PerformedBy { get; set; } = string.Empty;

    // Additional details (reason, comments, etc.)
    public string? Details { get; set; }

    // Timestamp of the action
    public DateTime PerformedAt { get; set; } = DateTime.UtcNow;

    // The previous values before the change (stored as JSON for flexibility)
    public string? PreviousValues { get; set; }

    // The new values after the change (stored as JSON for flexibility)
    public string? NewValues { get; set; }
}
