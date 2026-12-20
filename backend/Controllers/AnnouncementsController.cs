using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Dtos;
using MediaScheduler.Api.Models;
using Npgsql;

namespace MediaScheduler.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AnnouncementsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public AnnouncementsController(ApplicationDbContext context)
        {
            _context = context;
        }

        // GET: api/announcements
        // Public endpoint - no auth required
        [HttpGet]
        [AllowAnonymous]
        public async Task<ActionResult<IEnumerable<AnnouncementDto>>> GetActiveAnnouncements()
        {
            try
            {
                var now = DateTime.UtcNow;
                var announcements = await _context.Announcements
                    .Where(a => a.IsActive && a.StartDate <= now && a.EndDate >= now)
                    .OrderBy(a => a.Priority)
                    .ThenBy(a => a.StartDate)
                    .Select(a => new AnnouncementDto
                    {
                        Id = a.Id,
                        Title = a.Title,
                        Message = a.Message,
                        Priority = a.Priority,
                        Category = a.Category
                    })
                    .ToListAsync();

                return Ok(announcements);
            }
            catch (Npgsql.PostgresException ex) when (ex.SqlState == "42P01")
            {
                // Table doesn't exist yet - return empty list
                return Ok(new List<AnnouncementDto>());
            }
        }

        // GET: api/announcements/all
        // Admin only - get all announcements including inactive
        [HttpGet("all")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<IEnumerable<Announcement>>> GetAllAnnouncements()
        {
            try
            {
                return await _context.Announcements
                    .OrderByDescending(a => a.CreatedAt)
                    .ToListAsync();
            }
            catch (Npgsql.PostgresException ex) when (ex.SqlState == "42P01")
            {
                // Table doesn't exist yet - return empty list
                return Ok(new List<Announcement>());
            }
        }

        // GET: api/announcements/5
        [HttpGet("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<Announcement>> GetAnnouncement(int id)
        {
            var announcement = await _context.Announcements.FindAsync(id);

            if (announcement == null)
            {
                return NotFound();
            }

            return announcement;
        }

        // POST: api/announcements
        [HttpPost]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<Announcement>> CreateAnnouncement(AnnouncementCreateDto dto)
        {
            if (dto.StartDate >= dto.EndDate)
            {
                return BadRequest(new { message = "StartDate must be before EndDate" });
            }

            var announcement = new Announcement
            {
                Title = dto.Title,
                Message = dto.Message,
                StartDate = dto.StartDate,
                EndDate = dto.EndDate,
                Priority = dto.Priority,
                Category = dto.Category,
                CreatedBy = User.Identity?.Name ?? "Admin",
                CreatedByUserId = User.FindFirst("http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier")?.Value
            };

            _context.Announcements.Add(announcement);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetAnnouncement), new { id = announcement.Id }, announcement);
        }

        // PUT: api/announcements/5
        [HttpPut("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> UpdateAnnouncement(int id, AnnouncementUpdateDto dto)
        {
            if (dto.StartDate >= dto.EndDate)
            {
                return BadRequest(new { message = "StartDate must be before EndDate" });
            }

            var announcement = await _context.Announcements.FindAsync(id);
            if (announcement == null)
            {
                return NotFound();
            }

            announcement.Title = dto.Title;
            announcement.Message = dto.Message;
            announcement.StartDate = dto.StartDate;
            announcement.EndDate = dto.EndDate;
            announcement.Priority = dto.Priority;
            announcement.Category = dto.Category;
            announcement.IsActive = dto.IsActive;

            await _context.SaveChangesAsync();

            return NoContent();
        }

        // DELETE: api/announcements/5
        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> DeleteAnnouncement(int id)
        {
            var announcement = await _context.Announcements.FindAsync(id);
            if (announcement == null)
            {
                return NotFound();
            }

            _context.Announcements.Remove(announcement);
            await _context.SaveChangesAsync();

            return NoContent();
        }
    }
}
