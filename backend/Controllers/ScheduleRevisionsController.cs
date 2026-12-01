using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using Microsoft.AspNetCore.Authorization;

namespace MediaScheduler.Api.Controllers;

[ApiController]
[Route("api/schedulerevisions")]
[Authorize]
public class DailyScheduleEntryRevisionsController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public DailyScheduleEntryRevisionsController(ApplicationDbContext context)
    {
        _context = context;
    }

    // GET: api/entryrevisions?entryId=5
    [HttpGet]
    public async Task<ActionResult<IEnumerable<DailyScheduleEntryRevision>>> GetDailyScheduleEntryRevisions([FromQuery] int? entryId)
    {
        var query = _context.DailyScheduleEntryRevisions
            .Include(sr => sr.DailyScheduleEntry)
            .AsQueryable();

        if (entryId.HasValue)
        {
            query = query.Where(sr => sr.DailyScheduleEntryId == entryId.Value);
        }

        return Ok(await query.OrderByDescending(sr => sr.ChangedAt).ToListAsync());
    }

    // GET: api/entryrevisions/5
    [HttpGet("{id}")]
    public async Task<ActionResult<DailyScheduleEntryRevision>> GetDailyScheduleEntryRevision(int id)
    {
        var revision = await _context.DailyScheduleEntryRevisions
            .Include(sr => sr.DailyScheduleEntry)
            .FirstOrDefaultAsync(sr => sr.Id == id);
        if (revision == null) return NotFound();
        return Ok(revision);
    }
}
