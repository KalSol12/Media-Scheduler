using MediaScheduler.Api.Models;
using System.ComponentModel.DataAnnotations;

namespace MediaScheduler.Api.Dtos;

public class AnnouncementDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public AnnouncementPriority Priority { get; set; }
    public AnnouncementCategory Category { get; set; }
}

public class AnnouncementCreateDto
{
    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(1000)]
    public string Message { get; set; } = string.Empty;

    [Required]
    public DateTime StartDate { get; set; }

    [Required]
    public DateTime EndDate { get; set; }

    public AnnouncementPriority Priority { get; set; } = AnnouncementPriority.Medium;

    public AnnouncementCategory Category { get; set; } = AnnouncementCategory.General;
}

public class AnnouncementUpdateDto
{
    [Required]
    [MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required]
    [MaxLength(1000)]
    public string Message { get; set; } = string.Empty;

    [Required]
    public DateTime StartDate { get; set; }

    [Required]
    public DateTime EndDate { get; set; }

    public AnnouncementPriority Priority { get; set; } = AnnouncementPriority.Medium;

    public AnnouncementCategory Category { get; set; } = AnnouncementCategory.General;

    public bool IsActive { get; set; } = true;
}
