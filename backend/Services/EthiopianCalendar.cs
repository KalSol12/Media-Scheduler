namespace MediaScheduler.Api.Services;

/// <summary>
/// Ethiopian calendar (13 months x 30 days + Pagume) and Ethiopian clock
/// (12-hour clock offset by 6 hours from local time) conversions.
/// Uses Julian Day Number arithmetic — exact for any year.
/// </summary>
public static class EthiopianCalendar
{
    // JDN of 1 Meskerem, EC year 1 (proleptic)
    private const long EcEpochJdn = 1724221;

    private static readonly string[] MonthNames =
    {
        "Meskerem", "Tikimt", "Hidar", "Tahsas", "Tir", "Yekatit",
        "Megabit", "Miyazya", "Ginbot", "Sene", "Hamle", "Nehase", "Pagume"
    };

    // Leap years are every year congruent to 3 mod 4 (e.g. 2019, 2023, 2027)
    public static bool IsLeapYear(int ecYear) => ecYear % 4 == 3;

    public static int DaysInYear(int ecYear) => IsLeapYear(ecYear) ? 366 : 365;

    public static int DaysInMonth(int ecYear, int ecMonth)
        => ecMonth == 13 ? (IsLeapYear(ecYear) ? 6 : 5) : 30;

    // ---------- Julian Day Number helpers ----------

    private static long ToJdn(DateTime dt)
    {
        int a = (14 - dt.Month) / 12;
        int y = dt.Year + 4800 - a;
        int m = dt.Month + 12 * a - 3;
        return dt.Day + (153L * m + 2) / 5 + 365L * y + y / 4 - y / 100 + y / 400 - 32045;
    }

    // JDN of 1 Meskerem of the given EC year
    private static long Meskerem1Jdn(int ecYear)
        => EcEpochJdn + 365L * (ecYear - 1) + ecYear / 4;

    /// <summary>Convert a Gregorian date to (ecYear, ecMonth, ecDay).</summary>
    public static (int Year, int Month, int Day) ToEthiopic(DateTime gregorian)
    {
        long jdn = ToJdn(gregorian.Date);

        // Estimate the EC year, then adjust exactly
        int year = (int)((jdn - EcEpochJdn) / 365) + 1;
        while (Meskerem1Jdn(year + 1) <= jdn) year++;
        while (Meskerem1Jdn(year) > jdn) year--;

        int dayOfYear = (int)(jdn - Meskerem1Jdn(year)); // 0-based
        int month, day;
        if (dayOfYear < 360)
        {
            month = dayOfYear / 30 + 1;
            day = dayOfYear % 30 + 1;
        }
        else
        {
            month = 13;
            day = dayOfYear - 359; // Pagume day 1..5/6
        }

        return (year, month, day);
    }

    private static DateTime FromJdn(long jdn)
    {
        long a = jdn + 32044;
        long b = (4 * a + 3) / 146097;
        long c = a - (146097 * b) / 4;
        long d = (4 * c + 3) / 1461;
        long e = c - (1461 * d) / 4;
        long m = (5 * e + 2) / 153;
        int day = (int)(e - (153 * m + 2) / 5 + 1);
        int month = (int)(m + 3 - 12 * (m / 10));
        int year = (int)(100 * b + d - 4800 + m / 10);
        return new DateTime(year, month, day);
    }

    /// <summary>
    /// Convert an Ethiopian calendar date to the corresponding Gregorian date
    /// (returned at midnight, no time component).
    /// </summary>
    public static DateTime ToGregorian(int ecYear, int ecMonth, int ecDay)
    {
        int dayOfYear = ecMonth == 13
            ? 360 + (ecDay - 1)
            : (ecMonth - 1) * 30 + (ecDay - 1);
        return FromJdn(Meskerem1Jdn(ecYear) + dayOfYear);
    }

    /// <summary>
    /// The UTC time interval covering one whole Ethiopian calendar day. The
    /// Ethiopian scheduling day maps to the local (UTC+3) calendar date, so the
    /// returned interval starts at local midnight and spans 24 hours.
    /// </summary>
    public static (DateTime StartUtc, DateTime EndUtc) DayRangeUtc(
        int ecYear, int ecMonth, int ecDay)
    {
        // ToGregorian returns an Unspecified Kind date; stamp it as UTC so
        // Npgsql accepts it for "timestamp with time zone" columns/parameters.
        var startUtc = DateTime.SpecifyKind(
            ToGregorian(ecYear, ecMonth, ecDay).AddHours(-3), DateTimeKind.Utc);
        return (startUtc, startUtc.AddDays(1));
    }

    /// <summary>Format as "dd/MM/yyyy" (Ethiopian date).</summary>
    public static string ToEthiopianDate(DateTime gregorianUtc)
    {
        var local = gregorianUtc.AddHours(3); // Africa/Addis_Ababa (UTC+3)
        var (y, m, d) = ToEthiopic(local);
        return $"{d:D2}/{m:D2}/{y}";
    }

    /// <summary>Format as "d Month yyyy" e.g. "11 Meskerem 2012".</summary>
    public static string ToEthiopianDateLong(DateTime gregorianUtc)
    {
        var local = gregorianUtc.AddHours(3);
        var (y, m, d) = ToEthiopic(local);
        return $"{d} {MonthNames[m - 1]} {y}";
    }

    /// <summary>
    /// Ethiopian clock: the day starts at 06:00 local (= 12:00 ethio).
    /// Expects Ethiopia local time (UTC+3). Returns "h:mm day|night".
    /// </summary>
    public static string ToEthiopianClock(DateTime localTime)
    {
        int hour = localTime.Hour;
        int ethioHour = (hour + 6) % 12;
        if (ethioHour == 0) ethioHour = 12;
        // Day period: 06:00-17:59 local; night period: 18:00-05:59 local
        string period = hour >= 6 && hour < 18 ? "day" : "night";
        return $"{ethioHour}:{localTime.Minute:D2} {period}";
    }

    /// <summary>Convert a UTC timestamp to the Ethiopian clock (UTC+3).</summary>
    public static string ToEthiopianClockFromUtc(DateTime utcTime)
        => ToEthiopianClock(utcTime.AddHours(3));

    /// <summary>Full Ethiopian date + clock string for display.</summary>
    public static string ToEthiopianDisplay(DateTime utcTime)
        => $"{ToEthiopianDateLong(utcTime)}, {ToEthiopianClockFromUtc(utcTime)}";
}
