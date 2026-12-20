namespace MediaScheduler.Api.Models;

public enum AnnouncementPriority
{
    Low = 0,
    Medium = 1,
    High = 2
}

/// <summary>
/// Kind of announcement. Celebrations are rendered with a festive, animated
/// banner; Urgent announcements are highlighted; General announcements use the
/// neutral banner styling.
/// </summary>
public enum AnnouncementCategory
{
    General = 0,
    Celebration = 1,
    Urgent = 2
}

/// <summary>
/// Time-limited announcements displayed in a banner across all pages.
/// Admins can create announcements with start/end dates and priority levels.
/// Active announcements are fetched by the frontend and displayed to all users.
/// </summary>
public class Announcement
{
    public int Id { get; set; }

    public string Title { get; set; } = string.Empty;

    public string Message { get; set; } = string.Empty;

    public DateTime StartDate { get; set; }

    public DateTime EndDate { get; set; }

    public bool IsActive { get; set; } = true;

    public AnnouncementPriority Priority { get; set; } = AnnouncementPriority.Medium;

    public AnnouncementCategory Category { get; set; } = AnnouncementCategory.General;

    public string? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public string? CreatedByUserId { get; set; }
}
