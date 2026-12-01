using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;

namespace MediaScheduler.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class MediaProgramsController : ControllerBase
{
    private readonly ApplicationDbContext _context;

    public MediaProgramsController(ApplicationDbContext context)
    {
        _context = context;
    }

    // GET: api/mediaprograms
    [HttpGet]
    public async Task<ActionResult<IEnumerable<MediaProgram>>> GetMediaPrograms()
    {
        return Ok(await _context.MediaPrograms.ToListAsync());
    }

    // GET: api/mediaprograms/5
    [HttpGet("{id}")]
    public async Task<ActionResult<MediaProgram>> GetMediaProgram(int id)
    {
        var program = await _context.MediaPrograms.FindAsync(id);
        if (program == null) return NotFound();
        return Ok(program);
    }

    // POST: api/mediaprograms
    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<ActionResult<MediaProgram>> CreateMediaProgram(MediaProgram program)
    {
        _context.MediaPrograms.Add(program);
        await _context.SaveChangesAsync();
        return CreatedAtAction(nameof(GetMediaProgram), new { id = program.Id }, program);
    }

    // PUT: api/mediaprograms/5
    [HttpPut("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> UpdateMediaProgram(int id, MediaProgram program)
    {
        if (id != program.Id) return BadRequest();
        _context.Entry(program).State = EntityState.Modified;
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // DELETE: api/mediaprograms/5
    [HttpDelete("{id}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> DeleteMediaProgram(int id)
    {
        var program = await _context.MediaPrograms.FindAsync(id);
        if (program == null) return NotFound();
        _context.MediaPrograms.Remove(program);
        await _context.SaveChangesAsync();
        return NoContent();
    }
}