namespace MediaScheduler.Api.Models;

public enum ScheduleStatus
{
    Draft = 0,
    Pending = 1,
    Approved = 2,
    Rejected = 3,
    Withdrawn = 4,
    ChangesRequested = 5
}