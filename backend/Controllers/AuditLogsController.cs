using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using Microsoft.AspNetCore.Authorization;

namespace MediaScheduler.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class AuditLogsController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public AuditLogsController(ApplicationDbContext context)
    {
        _context = context;
    }

    // GET: api/auditlogs?entityType=Schedule&entityId=5
    [HttpGet]
    public async Task<ActionResult<IEnumerable<AuditLog>>> GetAuditLogs(
        [FromQuery] string? entityType,
        [FromQuery] int? entityId)
    {
        var query = _context.AuditLogs.AsQueryable();

        if (!string.IsNullOrEmpty(entityType))
        {
            query = query.Where(al => al.EntityType == entityType);
        }

        if (entityId.HasValue)
        {
            query = query.Where(al => al.EntityId == entityId.Value);
        }

        return Ok(await query.OrderByDescending(al => al.PerformedAt).ToListAsync());
    }

    // GET: api/auditlogs/5
    [HttpGet("{id}")]
    public async Task<ActionResult<AuditLog>> GetAuditLog(int id)
    {
        var log = await _context.AuditLogs.FindAsync(id);
        if (log == null) return NotFound();
        return Ok(log);
    }
}
