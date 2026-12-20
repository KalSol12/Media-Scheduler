using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using MediaScheduler.Api.Models;

namespace MediaScheduler.Api.Data;

public class ApplicationDbContext : IdentityDbContext<ApplicationUser>
{
    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    // Main entities
    public DbSet<MediaProgram> MediaPrograms => Set<MediaProgram>();

    public DbSet<Location> Locations => Set<Location>();

    public DbSet<DailyScheduleEntry> DailyScheduleEntries => Set<DailyScheduleEntry>();

    public DbSet<Approval> Approvals => Set<Approval>();

    // Personnel entities
    public DbSet<Employee> Employees => Set<Employee>();

    public DbSet<EmployeeRoleAssignment> EmployeeRoleAssignments
        => Set<EmployeeRoleAssignment>();

    public DbSet<DailyScheduleEntryPersonnel> DailyScheduleEntryPersonnel
        => Set<DailyScheduleEntryPersonnel>();

    public DbSet<DailyScheduleEntryRevision> DailyScheduleEntryRevisions
        => Set<DailyScheduleEntryRevision>();

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    public DbSet<ScheduleDateContainer> ScheduleDateContainers
        => Set<ScheduleDateContainer>();

    public DbSet<CameramanReservation> CameramanReservations
        => Set<CameramanReservation>();

    public DbSet<Announcement> Announcements => Set<Announcement>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // PROGRAM CONFIGURATION
        modelBuilder.Entity<MediaProgram>()
            .Property(p => p.Title)
            .HasMaxLength(150)
            .IsRequired();

        // LOCATION CONFIGURATION
        modelBuilder.Entity<Location>()
            .Property(l => l.LocationName)
            .HasMaxLength(100)
            .IsRequired();

        // EMPLOYEE CONFIGURATION
        modelBuilder.Entity<Employee>()
            .HasIndex(e => e.EmployeeCode)
            .IsUnique();

        modelBuilder.Entity<Employee>()
            .Property(e => e.FullName)
            .HasMaxLength(150)
            .IsRequired();

        // EMPLOYEE ROLE CONFIGURATION
        modelBuilder.Entity<EmployeeRoleAssignment>()
            .Property(r => r.Role)
            .HasConversion<string>();

        modelBuilder.Entity<EmployeeRoleAssignment>()
            .Property(r => r.IsActive)
            .HasDefaultValue(true);

        modelBuilder.Entity<EmployeeRoleAssignment>()
            .HasIndex(r => new
            {
                r.EmployeeId,
                r.Role
            })
            .IsUnique();

        modelBuilder.Entity<EmployeeRoleAssignment>()
            .HasOne(r => r.Employee)
            .WithMany(e => e.Roles)
            .HasForeignKey(r => r.EmployeeId)
            .OnDelete(DeleteBehavior.Restrict);

        // DAILY SCHEDULE ENTRY CONFIGURATION
        modelBuilder.Entity<DailyScheduleEntry>()
            .Property(s => s.Status)
            .HasConversion<string>();

        modelBuilder.Entity<DailyScheduleEntry>()
            .Property(s => s.SerialNumber)
            .HasMaxLength(50);

        modelBuilder.Entity<DailyScheduleEntry>()
            .Property(s => s.WorkContent)
            .HasMaxLength(500);

        modelBuilder.Entity<DailyScheduleEntry>()
            .Property(s => s.EthiopianDate)
            .HasMaxLength(50);

        modelBuilder.Entity<DailyScheduleEntry>()
            .Property(s => s.PreparedBy)
            .HasMaxLength(150)
            .IsRequired();

        modelBuilder.Entity<DailyScheduleEntry>()
            .HasOne(s => s.Owner)
            .WithMany()
            .HasForeignKey(s => s.OwnerUserId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<DailyScheduleEntry>()
            .HasIndex(s => s.OwnerUserId);

        modelBuilder.Entity<DailyScheduleEntry>()
            .HasOne(s => s.Container)
            .WithMany(c => c.Entries)
            .HasForeignKey(s => s.ContainerId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<DailyScheduleEntry>()
            .ToTable(t => t.HasCheckConstraint(
                "CK_DailyScheduleEntries_ValidTime",
                "\"StartTime\" < \"EndTime\""
            ));

        modelBuilder.Entity<DailyScheduleEntry>()
            .HasIndex(s => new
            {
                s.LocationId,
                s.StartTime,
                s.EndTime
            });

        // DAILY SCHEDULE ENTRY PERSONNEL CONFIGURATION
        modelBuilder.Entity<DailyScheduleEntryPersonnel>()
            .HasOne(sp => sp.DailyScheduleEntry)
            .WithMany(s => s.Personnel)
            .HasForeignKey(sp => sp.DailyScheduleEntryId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<DailyScheduleEntryPersonnel>()
            .HasOne(sp => sp.EmployeeRoleAssignment)
            .WithMany(r => r.DailyScheduleEntryPersonnel)
            .HasForeignKey(sp => sp.EmployeeRoleAssignmentId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<DailyScheduleEntryPersonnel>()
            .HasIndex(sp => new
            {
                sp.DailyScheduleEntryId,
                sp.EmployeeRoleAssignmentId
            })
            .IsUnique();

        // APPROVAL CONFIGURATION
        modelBuilder.Entity<Approval>()
            .Property(a => a.Decision)
            .HasConversion<string>();

        modelBuilder.Entity<DailyScheduleEntry>()
            .HasOne(s => s.Approval)
            .WithOne(a => a.DailyScheduleEntry)
            .HasForeignKey<Approval>(a => a.ScheduleId);

        // DAILY SCHEDULE ENTRY REVISION CONFIGURATION
        modelBuilder.Entity<DailyScheduleEntryRevision>()
            .HasOne(sr => sr.DailyScheduleEntry)
            .WithMany(s => s.Revisions)
            .HasForeignKey(sr => sr.DailyScheduleEntryId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<DailyScheduleEntryRevision>()
            .HasIndex(sr => sr.DailyScheduleEntryId);

        // DATE CONTAINER CONFIGURATION — one row per Ethiopian calendar day
        modelBuilder.Entity<ScheduleDateContainer>()
            .HasIndex(c => new { c.EcYear, c.EcMonth, c.EcDay })
            .IsUnique();

        // CAMERAMAN RESERVATION CONFIGURATION
        modelBuilder.Entity<CameramanReservation>()
            .Property(r => r.Status)
            .HasConversion<string>();

        modelBuilder.Entity<CameramanReservation>()
            .Property(r => r.CreatedBy)
            .HasMaxLength(150);

        modelBuilder.Entity<CameramanReservation>()
            .HasOne(r => r.EmployeeRoleAssignment)
            .WithMany()
            .HasForeignKey(r => r.EmployeeRoleAssignmentId)
            .OnDelete(DeleteBehavior.Restrict);

        // Optional location — kept when the location is deleted so the
        // reservation history survives.
        modelBuilder.Entity<CameramanReservation>()
            .HasOne(r => r.Location)
            .WithMany()
            .HasForeignKey(r => r.LocationId)
            .OnDelete(DeleteBehavior.SetNull);

        // Optional program link, kept on the reservation so the actual schedule
        // is never modified. Cleared when the program entry is deleted.
        modelBuilder.Entity<CameramanReservation>()
            .HasOne(r => r.ScheduleEntry)
            .WithMany()
            .HasForeignKey(r => r.ScheduleEntryId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<CameramanReservation>()
            .HasIndex(r => new { r.EcYear, r.EcMonth, r.EcDay });

        // A cameraman can hold at most one active reservation per Ethiopian day.
        modelBuilder.Entity<CameramanReservation>()
            .HasIndex(r => new
            {
                r.EmployeeRoleAssignmentId,
                r.EcYear,
                r.EcMonth,
                r.EcDay
            })
            .IsUnique()
            .HasFilter("\"Status\" = 'Active'");

        // ANNOUNCEMENT CONFIGURATION
        modelBuilder.Entity<Announcement>()
            .Property(a => a.Title)
            .HasMaxLength(200)
            .IsRequired();

        modelBuilder.Entity<Announcement>()
            .Property(a => a.Message)
            .HasMaxLength(1000)
            .IsRequired();

        modelBuilder.Entity<Announcement>()
            .Property(a => a.Priority)
            .HasConversion<string>();

        modelBuilder.Entity<Announcement>()
            .Property(a => a.Category)
            .HasConversion<string>();

        modelBuilder.Entity<Announcement>()
            .Property(a => a.CreatedBy)
            .HasMaxLength(150);

        modelBuilder.Entity<Announcement>()
            .HasIndex(a => new { a.StartDate, a.EndDate });

        // AUDIT LOG CONFIGURATION
        modelBuilder.Entity<AuditLog>()
            .HasIndex(al => new { al.EntityType, al.EntityId, al.PerformedAt });

        modelBuilder.Entity<AuditLog>()
            .Property(al => al.EntityType)
            .HasMaxLength(100);

        modelBuilder.Entity<AuditLog>()
            .Property(al => al.Action)
            .HasMaxLength(50);

        // APPLICATION USER CONFIGURATION
        modelBuilder.Entity<ApplicationUser>()
            .HasOne(u => u.Employee)
            .WithMany()
            .HasForeignKey(u => u.EmployeeId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}