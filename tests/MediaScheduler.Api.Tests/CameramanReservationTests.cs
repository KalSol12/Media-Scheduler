using MediaScheduler.Api.Data;
using MediaScheduler.Api.Models;
using MediaScheduler.Api.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace MediaScheduler.Api.Tests;

public class CameramanReservationTests
{
    private static ApplicationDbContext NewContext(string name)
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseInMemoryDatabase(name)
            .Options;
        return new ApplicationDbContext(options);
    }

    // ---- Ethiopian calendar helpers used by reservations ----

    [Theory]
    [InlineData(2012, 1, 1, 2019, 9, 12)]
    [InlineData(2012, 2, 1, 2019, 10, 12)]
    [InlineData(2011, 13, 6, 2019, 9, 11)]
    [InlineData(2017, 1, 1, 2024, 9, 11)]
    public void ToGregorian_Matches_Known_Dates(
        int ec, int em, int ed, int gy, int gm, int gd)
    {
        Assert.Equal(new DateTime(gy, gm, gd), EthiopianCalendar.ToGregorian(ec, em, ed));
    }

    [Fact]
    public void ToGregorian_RoundTrips_With_ToEthiopic()
    {
        var gregorian = new DateTime(2019, 10, 12);
        var (y, m, d) = EthiopianCalendar.ToEthiopic(gregorian);
        Assert.Equal(gregorian, EthiopianCalendar.ToGregorian(y, m, d));
    }

    [Fact]
    public void DayRangeUtc_Starts_At_Local_Midnight_And_Spans_24_Hours()
    {
        // 1 Meskerem 2012 = 12 Sept 2019 (Gregorian). Ethiopia is UTC+3, so the
        // Ethiopian calendar day starts at 21:00 UTC on the previous Gregorian day.
        var (startUtc, endUtc) = EthiopianCalendar.DayRangeUtc(2012, 1, 1);

        Assert.Equal(new DateTime(2019, 9, 11, 21, 0, 0), startUtc);
        Assert.Equal(new DateTime(2019, 9, 12, 21, 0, 0), endUtc);
        Assert.Equal(TimeSpan.FromDays(1), endUtc - startUtc);

        // Must be UTC Kind so Npgsql accepts it for "timestamp with time zone".
        Assert.Equal(DateTimeKind.Utc, startUtc.Kind);
        Assert.Equal(DateTimeKind.Utc, endUtc.Kind);
    }

    // ---- seeding helpers ----

    private static async Task<int> SeedCameramanAsync(
        ApplicationDbContext ctx, string name, string code)
    {
        var emp = new Employee { EmployeeCode = code, FullName = name };
        ctx.Employees.Add(emp);
        await ctx.SaveChangesAsync();

        var ra = new EmployeeRoleAssignment
        {
            EmployeeId = emp.Id,
            Role = PersonnelRole.Cameraman,
            IsActive = true
        };
        ctx.EmployeeRoleAssignments.Add(ra);
        await ctx.SaveChangesAsync();
        return ra.Id;
    }

    private static async Task SeedReservationAsync(
        ApplicationDbContext ctx,
        int roleAssignmentId,
        int ecYear, int ecMonth, int ecDay,
        ReservationStatus status = ReservationStatus.Active)
    {
        var (startUtc, endUtc) = EthiopianCalendar.DayRangeUtc(ecYear, ecMonth, ecDay);
        ctx.CameramanReservations.Add(new CameramanReservation
        {
            EmployeeRoleAssignmentId = roleAssignmentId,
            EcYear = ecYear,
            EcMonth = ecMonth,
            EcDay = ecDay,
            StartTime = startUtc,
            EndTime = endUtc,
            Status = status,
            CreatedBy = "admin"
        });
        await ctx.SaveChangesAsync();
    }

    private static async Task<DailyScheduleEntry> SeedProgramAsync(
        ApplicationDbContext ctx,
        DateTime start,
        DateTime end,
        int? assignRoleAssignmentId = null,
        ScheduleStatus status = ScheduleStatus.Approved)
    {
        var loc = new Location { LocationName = "Studio A" };
        ctx.Locations.Add(loc);
        await ctx.SaveChangesAsync();

        var entry = new DailyScheduleEntry
        {
            ProgramId = 1,
            LocationId = loc.Id,
            StartTime = start,
            EndTime = end,
            Status = status,
            PreparedBy = "admin"
        };
        ctx.DailyScheduleEntries.Add(entry);
        await ctx.SaveChangesAsync();

        if (assignRoleAssignmentId != null)
        {
            ctx.DailyScheduleEntryPersonnel.Add(new DailyScheduleEntryPersonnel
            {
                DailyScheduleEntryId = entry.Id,
                EmployeeRoleAssignmentId = assignRoleAssignmentId.Value
            });
            await ctx.SaveChangesAsync();
        }
        return entry;
    }

    // ---- service behaviour ----

    [Fact]
    public async Task GetDayReservations_Returns_Only_Active_For_The_Day()
    {
        await using var ctx = NewContext(nameof(GetDayReservations_Returns_Only_Active_For_The_Day));
        var ra1 = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var ra2 = await SeedCameramanAsync(ctx, "Beza Cam", "C-002");
        await SeedReservationAsync(ctx, ra1, 2019, 2, 13);
        await SeedReservationAsync(ctx, ra2, 2019, 2, 13, ReservationStatus.Cancelled);
        // A reservation on another day must not leak into this query.
        await SeedReservationAsync(ctx, ra1, 2019, 2, 14);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var result = await svc.GetDayReservationsAsync(2019, 2, 13);

        Assert.Single(result);
        Assert.Equal("Abel Cam", result[0].EmployeeName);
        Assert.False(result[0].IsAssigned);
    }

    [Fact]
    public async Task GetDayReservations_Flags_Assigned_Cameraman()
    {
        await using var ctx = NewContext(nameof(GetDayReservations_Flags_Assigned_Cameraman));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        await SeedReservationAsync(ctx, raId, 2019, 2, 13);

        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var entry = await SeedProgramAsync(
            ctx, dayStart.AddHours(6), dayStart.AddHours(8), raId);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var result = await svc.GetDayReservationsAsync(2019, 2, 13);

        Assert.Single(result);
        Assert.True(result[0].IsAssigned);
        Assert.Equal(entry.Id, result[0].AssignedScheduleEntryId);
    }

    [Fact]
    public async Task GetAvailableReservedCameramen_Excludes_Busy_And_Returns_Free()
    {
        await using var ctx = NewContext(
            nameof(GetAvailableReservedCameramen_Excludes_Busy_And_Returns_Free));
        var busyRa = await SeedCameramanAsync(ctx, "Busy Cam", "C-100");
        var freeRa = await SeedCameramanAsync(ctx, "Free Cam", "C-101");
        await SeedReservationAsync(ctx, busyRa, 2019, 2, 13);
        await SeedReservationAsync(ctx, freeRa, 2019, 2, 13);

        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var windowStart = dayStart.AddHours(6);
        var windowEnd = dayStart.AddHours(7);

        // The busy cameraman already holds an overlapping program.
        await SeedProgramAsync(ctx, windowStart, windowEnd, busyRa);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var result = await svc.GetAvailableReservedCameramenAsync(windowStart, windowEnd);

        Assert.Single(result);
        Assert.Equal("Free Cam", result[0].EmployeeName);
    }

    [Fact]
    public async Task GetAvailableReservedCameramen_Excludes_Reservation_From_Another_Day()
    {
        await using var ctx = NewContext(
            nameof(GetAvailableReservedCameramen_Excludes_Reservation_From_Another_Day));
        var raId = await SeedCameramanAsync(ctx, "Other Day Cam", "C-300");
        await SeedReservationAsync(ctx, raId, 2019, 2, 14);

        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var result = await svc.GetAvailableReservedCameramenAsync(
            dayStart.AddHours(6), dayStart.AddHours(7));

        Assert.Empty(result);
    }

    [Fact]
    public async Task GetAvailableReservedCameramen_ExcludeEntryId_Ignores_Self()
    {
        await using var ctx = NewContext(
            nameof(GetAvailableReservedCameramen_ExcludeEntryId_Ignores_Self));
        var raId = await SeedCameramanAsync(ctx, "Self Cam", "C-200");
        await SeedReservationAsync(ctx, raId, 2019, 2, 13);

        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var windowStart = dayStart.AddHours(6);
        var windowEnd = dayStart.AddHours(7);

        // The cameraman is already on this very program (as during an edit).
        var entry = await SeedProgramAsync(ctx, windowStart, windowEnd, raId);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));

        var withoutExclude = await svc.GetAvailableReservedCameramenAsync(windowStart, windowEnd);
        Assert.Empty(withoutExclude);

        var withExclude = await svc.GetAvailableReservedCameramenAsync(
            windowStart, windowEnd, entry.Id);
        Assert.Single(withExclude);
    }

    [Fact]
    public async Task Cancelled_Reservation_Is_Kept_But_Not_Returned_By_Default()
    {
        await using var ctx = NewContext(
            nameof(Cancelled_Reservation_Is_Kept_But_Not_Returned_By_Default));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        await SeedReservationAsync(ctx, raId, 2019, 2, 13, ReservationStatus.Cancelled);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));

        var active = await svc.GetDayReservationsAsync(2019, 2, 13);
        Assert.Empty(active);

        var all = await svc.GetDayReservationsAsync(2019, 2, 13, includeCancelled: true);
        Assert.Single(all);
        Assert.Equal(ReservationStatus.Cancelled, all[0].Status);
    }

    // ---- read visibility (admin all / cameraman own / others none) ----

    [Fact]
    public async Task Visibility_Admin_Sees_All_With_No_Restriction()
    {
        await using var ctx = NewContext(nameof(Visibility_Admin_Sees_All_With_No_Restriction));

        var visibility = await CameramanReservationVisibilityPolicy.ResolveAsync(
            ctx, employeeId: null, isAdmin: true);

        Assert.True(visibility.ViewAll);
        Assert.True(visibility.CanView);
        Assert.Null(visibility.RestrictToEmployeeId);
    }

    [Fact]
    public async Task Visibility_Cameraman_Sees_Only_Own()
    {
        await using var ctx = NewContext(nameof(Visibility_Cameraman_Sees_Only_Own));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var employeeId = (await ctx.EmployeeRoleAssignments.FindAsync(raId))!.EmployeeId;

        var visibility = await CameramanReservationVisibilityPolicy.ResolveAsync(
            ctx, employeeId, isAdmin: false);

        Assert.False(visibility.ViewAll);
        Assert.True(visibility.CanView);
        Assert.Equal(employeeId, visibility.RestrictToEmployeeId);
    }

    [Fact]
    public async Task Visibility_Reporter_Sees_All_Read_Only()
    {
        await using var ctx = NewContext(nameof(Visibility_Reporter_Sees_All_Read_Only));
        var emp = new Employee { EmployeeCode = "R-001", FullName = "Reporter One" };
        ctx.Employees.Add(emp);
        await ctx.SaveChangesAsync();
        ctx.EmployeeRoleAssignments.Add(new EmployeeRoleAssignment
        {
            EmployeeId = emp.Id,
            Role = PersonnelRole.Reporter,
            IsActive = true
        });
        await ctx.SaveChangesAsync();

        var visibility = await CameramanReservationVisibilityPolicy.ResolveAsync(
            ctx, emp.Id, isAdmin: false);

        Assert.True(visibility.ViewAll);
        Assert.True(visibility.CanView);
        Assert.Null(visibility.RestrictToEmployeeId);
    }

    [Fact]
    public async Task Visibility_Other_Employee_And_Unlinked_User_See_Nothing()
    {
        await using var ctx = NewContext(
            nameof(Visibility_Other_Employee_And_Unlinked_User_See_Nothing));
        var emp = new Employee { EmployeeCode = "D-001", FullName = "Director One" };
        ctx.Employees.Add(emp);
        await ctx.SaveChangesAsync();
        ctx.EmployeeRoleAssignments.Add(new EmployeeRoleAssignment
        {
            EmployeeId = emp.Id,
            Role = PersonnelRole.Director,
            IsActive = true
        });
        await ctx.SaveChangesAsync();

        var director = await CameramanReservationVisibilityPolicy.ResolveAsync(
            ctx, emp.Id, isAdmin: false);
        Assert.False(director.CanView);
        Assert.False(director.ViewAll);

        var unlinked = await CameramanReservationVisibilityPolicy.ResolveAsync(
            ctx, employeeId: null, isAdmin: false);
        Assert.False(unlinked.CanView);
    }

    [Fact]
    public async Task GetDayReservations_Restricts_To_One_Employee()
    {
        await using var ctx = NewContext(nameof(GetDayReservations_Restricts_To_One_Employee));
        var ra1 = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var ra2 = await SeedCameramanAsync(ctx, "Beza Cam", "C-002");
        await SeedReservationAsync(ctx, ra1, 2019, 2, 13);
        await SeedReservationAsync(ctx, ra2, 2019, 2, 13);

        var emp1 = (await ctx.EmployeeRoleAssignments.FindAsync(ra1))!.EmployeeId;
        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));

        var own = await svc.GetDayReservationsAsync(
            2019, 2, 13, restrictToEmployeeId: emp1);
        Assert.Single(own);
        Assert.Equal("Abel Cam", own[0].EmployeeName);

        var all = await svc.GetDayReservationsAsync(2019, 2, 13);
        Assert.Equal(2, all.Count);
    }

    [Fact]
    public async Task GetRangeReservations_Restricts_To_One_Employee()
    {
        await using var ctx = NewContext(nameof(GetRangeReservations_Restricts_To_One_Employee));
        var ra1 = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var ra2 = await SeedCameramanAsync(ctx, "Beza Cam", "C-002");
        await SeedReservationAsync(ctx, ra1, 2019, 2, 13);
        await SeedReservationAsync(ctx, ra2, 2019, 2, 13);

        var emp2 = (await ctx.EmployeeRoleAssignments.FindAsync(ra2))!.EmployeeId;
        var (start, end) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var own = await svc.GetRangeReservationsAsync(
            start, end, restrictToEmployeeId: emp2);

        Assert.Single(own);
        Assert.Equal("Beza Cam", own[0].EmployeeName);
    }

    // ---- optional standby window (recorded as-is, never conflict-checked) ----

    [Fact]
    public async Task WholeDay_Reservation_Is_Flagged_WholeDay()
    {
        await using var ctx = NewContext(nameof(WholeDay_Reservation_Is_Flagged_WholeDay));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        await SeedReservationAsync(ctx, raId, 2019, 2, 13);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var day = await svc.GetDayReservationsAsync(2019, 2, 13);

        Assert.Single(day);
        Assert.True(day[0].IsWholeDay);
    }

    [Fact]
    public async Task Optional_Window_Is_Stored_As_Is_And_Not_WholeDay()
    {
        await using var ctx = NewContext(
            nameof(Optional_Window_Is_Stored_As_Is_And_Not_WholeDay));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var windowStart = dayStart.AddHours(6);
        var windowEnd = dayStart.AddHours(9);

        ctx.CameramanReservations.Add(new CameramanReservation
        {
            EmployeeRoleAssignmentId = raId,
            EcYear = 2019,
            EcMonth = 2,
            EcDay = 13,
            StartTime = windowStart,
            EndTime = windowEnd,
            Status = ReservationStatus.Active,
            CreatedBy = "admin"
        });
        await ctx.SaveChangesAsync();

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var day = await svc.GetDayReservationsAsync(2019, 2, 13);

        Assert.Single(day);
        Assert.False(day[0].IsWholeDay);
        Assert.Equal(windowStart, day[0].StartTime);
        Assert.Equal(windowEnd, day[0].EndTime);
    }

    // ---- optional program assignment (direct, no time/assignment check) ----

    [Fact]
    public async Task AssignToScheduleEntry_Adds_Personnel_Without_Conflict_Check()
    {
        await using var ctx = NewContext(
            nameof(AssignToScheduleEntry_Adds_Personnel_Without_Conflict_Check));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);

        // The cameraman already holds an overlapping program — a real conflict.
        await SeedProgramAsync(ctx, dayStart.AddHours(6), dayStart.AddHours(8), raId);
        // A second, overlapping program; assigning here must NOT be blocked.
        var target = await SeedProgramAsync(
            ctx, dayStart.AddHours(5), dayStart.AddHours(7));

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var ok = await svc.AssignToScheduleEntryAsync(target.Id, new[] { raId });

        Assert.True(ok);
        var rows = await ctx.DailyScheduleEntryPersonnel
            .Where(p => p.DailyScheduleEntryId == target.Id)
            .ToListAsync();
        Assert.Single(rows);
        Assert.Equal(raId, rows[0].EmployeeRoleAssignmentId);
    }

    [Fact]
    public async Task AssignToScheduleEntry_Is_Idempotent()
    {
        await using var ctx = NewContext(nameof(AssignToScheduleEntry_Is_Idempotent));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var target = await SeedProgramAsync(
            ctx, dayStart.AddHours(6), dayStart.AddHours(8));

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        await svc.AssignToScheduleEntryAsync(target.Id, new[] { raId });
        await svc.AssignToScheduleEntryAsync(target.Id, new[] { raId });

        var rows = await ctx.DailyScheduleEntryPersonnel
            .Where(p => p.DailyScheduleEntryId == target.Id)
            .ToListAsync();
        Assert.Single(rows);
    }

    [Fact]
    public async Task AssignToScheduleEntry_Returns_False_For_Missing_Entry()
    {
        await using var ctx = NewContext(
            nameof(AssignToScheduleEntry_Returns_False_For_Missing_Entry));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var ok = await svc.AssignToScheduleEntryAsync(9999, new[] { raId });

        Assert.False(ok);
    }

    // ---- editing the program link replaces it (move or clear) ----

    [Fact]
    public async Task SetReservationProgram_Moves_Assignment_To_New_Target()
    {
        await using var ctx = NewContext(
            nameof(SetReservationProgram_Moves_Assignment_To_New_Target));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        await SeedReservationAsync(ctx, raId, 2019, 2, 13);

        var (dayStart, dayEnd) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var first = await SeedProgramAsync(
            ctx, dayStart.AddHours(6), dayStart.AddHours(8), raId);
        var second = await SeedProgramAsync(
            ctx, dayStart.AddHours(9), dayStart.AddHours(11));

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var moved = await svc.SetReservationProgramAsync(
            raId, second.Id, dayStart, dayEnd);

        Assert.True(moved);
        // The cameraman is detached from the old program and attached to the new.
        Assert.False(await ctx.DailyScheduleEntryPersonnel.AnyAsync(p =>
            p.DailyScheduleEntryId == first.Id
            && p.EmployeeRoleAssignmentId == raId));
        Assert.True(await ctx.DailyScheduleEntryPersonnel.AnyAsync(p =>
            p.DailyScheduleEntryId == second.Id
            && p.EmployeeRoleAssignmentId == raId));

        var day = await svc.GetDayReservationsAsync(2019, 2, 13);
        Assert.Single(day);
        Assert.True(day[0].IsAssigned);
        Assert.Equal(second.Id, day[0].AssignedScheduleEntryId);
    }

    [Fact]
    public async Task SetReservationProgram_Clears_Assignment_When_Target_Is_Null()
    {
        await using var ctx = NewContext(
            nameof(SetReservationProgram_Clears_Assignment_When_Target_Is_Null));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        await SeedReservationAsync(ctx, raId, 2019, 2, 13);

        var (dayStart, dayEnd) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var entry = await SeedProgramAsync(
            ctx, dayStart.AddHours(6), dayStart.AddHours(8), raId);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var cleared = await svc.SetReservationProgramAsync(
            raId, null, dayStart, dayEnd);

        Assert.True(cleared);
        Assert.False(await ctx.DailyScheduleEntryPersonnel.AnyAsync(p =>
            p.DailyScheduleEntryId == entry.Id
            && p.EmployeeRoleAssignmentId == raId));

        var day = await svc.GetDayReservationsAsync(2019, 2, 13);
        Assert.Single(day);
        Assert.False(day[0].IsAssigned);
    }

    [Fact]
    public async Task SetReservationProgram_Returns_False_For_Missing_Entry()
    {
        await using var ctx = NewContext(
            nameof(SetReservationProgram_Returns_False_For_Missing_Entry));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var (dayStart, dayEnd) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);
        var ok = await svc.SetReservationProgramAsync(raId, 9999, dayStart, dayEnd);

        Assert.False(ok);
    }

    // ---- a cameraman assigned outside the standby window stays available ----

    [Fact]
    public async Task GetDayReservations_Windowed_Reservation_Is_Available_When_Program_Is_Outside_Window()
    {
        await using var ctx = NewContext(
            nameof(GetDayReservations_Windowed_Reservation_Is_Available_When_Program_Is_Outside_Window));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);

        // Standby window 2-4 hours into the day.
        ctx.CameramanReservations.Add(new CameramanReservation
        {
            EmployeeRoleAssignmentId = raId,
            EcYear = 2019, EcMonth = 2, EcDay = 13,
            StartTime = dayStart.AddHours(2),
            EndTime = dayStart.AddHours(4),
            Status = ReservationStatus.Active,
            CreatedBy = "admin"
        });
        await ctx.SaveChangesAsync();

        // Program at 8-9, outside the standby window.
        await SeedProgramAsync(ctx, dayStart.AddHours(8), dayStart.AddHours(9), raId);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var day = await svc.GetDayReservationsAsync(2019, 2, 13);

        Assert.Single(day);
        Assert.False(day[0].IsAssigned);
        Assert.Null(day[0].AssignedScheduleEntryId);
    }

    [Fact]
    public async Task GetDayReservations_Windowed_Reservation_Is_Assigned_When_Program_Overlaps_Window()
    {
        await using var ctx = NewContext(
            nameof(GetDayReservations_Windowed_Reservation_Is_Assigned_When_Program_Overlaps_Window));
        var raId = await SeedCameramanAsync(ctx, "Abel Cam", "C-001");
        var (dayStart, _) = EthiopianCalendar.DayRangeUtc(2019, 2, 13);

        ctx.CameramanReservations.Add(new CameramanReservation
        {
            EmployeeRoleAssignmentId = raId,
            EcYear = 2019, EcMonth = 2, EcDay = 13,
            StartTime = dayStart.AddHours(2),
            EndTime = dayStart.AddHours(4),
            Status = ReservationStatus.Active,
            CreatedBy = "admin"
        });
        await ctx.SaveChangesAsync();

        // Program at 3-5, overlapping the standby window.
        var entry = await SeedProgramAsync(
            ctx, dayStart.AddHours(3), dayStart.AddHours(5), raId);

        var svc = new CameramanReservationService(ctx, new ConflictDetectionService(ctx));
        var day = await svc.GetDayReservationsAsync(2019, 2, 13);

        Assert.Single(day);
        Assert.True(day[0].IsAssigned);
        Assert.Equal(entry.Id, day[0].AssignedScheduleEntryId);
    }
}
