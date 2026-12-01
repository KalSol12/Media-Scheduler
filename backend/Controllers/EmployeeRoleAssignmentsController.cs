using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using Microsoft.AspNetCore.Authorization;

namespace MediaScheduler.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class EmployeeRoleAssignmentsController : ControllerBase
    {
        private readonly ApplicationDbContext _context;

        public EmployeeRoleAssignmentsController(ApplicationDbContext context)
        {
            _context = context;
        }

        // GET: api/EmployeeRoleAssignments
        [HttpGet]
        public async Task<ActionResult<IEnumerable<EmployeeRoleAssignment>>> GetEmployeeRoleAssignments()
        {
            return await _context.EmployeeRoleAssignments.ToListAsync();
        }

        // GET: api/EmployeeRoleAssignments/5
        [HttpGet("{id}")]
        public async Task<ActionResult<EmployeeRoleAssignment>> GetEmployeeRoleAssignment(int id)
        {
            var employeeRoleAssignment = await _context.EmployeeRoleAssignments.FindAsync(id);

            if (employeeRoleAssignment == null)
            {
                return NotFound();
            }

            return employeeRoleAssignment;
        }

        // PUT: api/EmployeeRoleAssignments/5
        // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
        [HttpPut("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> PutEmployeeRoleAssignment(int id, EmployeeRoleAssignment employeeRoleAssignment)
        {
            if (id != employeeRoleAssignment.Id)
            {
                return BadRequest();
            }

            _context.Entry(employeeRoleAssignment).State = EntityState.Modified;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                if (!EmployeeRoleAssignmentExists(id))
                {
                    return NotFound();
                }
                else
                {
                    throw;
                }
            }

            return NoContent();
        }

        // POST: api/EmployeeRoleAssignments
        // To protect from overposting attacks, see https://go.microsoft.com/fwlink/?linkid=2123754
        [HttpPost]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<EmployeeRoleAssignment>> PostEmployeeRoleAssignment(EmployeeRoleAssignment employeeRoleAssignment)
        {
            _context.EmployeeRoleAssignments.Add(employeeRoleAssignment);
            await _context.SaveChangesAsync();

            return CreatedAtAction("GetEmployeeRoleAssignment", new { id = employeeRoleAssignment.Id }, employeeRoleAssignment);
        }

        // DELETE: api/EmployeeRoleAssignments/5
        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> DeleteEmployeeRoleAssignment(int id)
        {
            var employeeRoleAssignment = await _context.EmployeeRoleAssignments.FindAsync(id);
            if (employeeRoleAssignment == null)
            {
                return NotFound();
            }

            _context.EmployeeRoleAssignments.Remove(employeeRoleAssignment);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        private bool EmployeeRoleAssignmentExists(int id)
        {
            return _context.EmployeeRoleAssignments.Any(e => e.Id == id);
        }
    }
}
