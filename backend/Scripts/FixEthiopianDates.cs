using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Services;

namespace MediaScheduler.Api.Scripts;

/// <summary>
/// Recomputes EthiopianDate for all schedules using the corrected timezone logic.
/// Run this after deploying the timezone fix to correct existing data.
/// </summary>
public static class FixEthiopianDates
{
    public static async Task RecomputeAllAsync(ApplicationDbContext context)
    {
        var schedules = await context.DailyScheduleEntries.ToListAsync();

        int updated = 0;
        foreach (var schedule in schedules)
        {
            var computedDate = EthiopianCalendar.ToEthiopianDate(schedule.StartTime);
            if (schedule.EthiopianDate != computedDate)
            {
                schedule.EthiopianDate = computedDate;
                schedule.LastUpdatedAt = DateTime.UtcNow;
                updated++;
            }
        }

        if (updated > 0)
        {
            await context.SaveChangesAsync();
            Console.WriteLine($"Updated EthiopianDate for {updated} schedules.");
        }
        else
        {
            Console.WriteLine("No schedules needed EthiopianDate updates.");
        }
    }
}
