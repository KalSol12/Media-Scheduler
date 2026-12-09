using MediaScheduler.Api.Services;
using Xunit;

namespace MediaScheduler.Api.Tests;

public class EthiopianCalendarTests
{
    // ---- Ethiopian calendar ----

    [Fact]
    public void Meskerem1_2012_Is_Sept12_2019()
    {
        // EC 2011 is a leap year (2011 % 4 == 3), so ENY 2012 starts Sept 12
        var (y, m, d) = EthiopianCalendar.ToEthiopic(new DateTime(2019, 9, 12));
        Assert.Equal((2012, 1, 1), (y, m, d));
    }

    [Fact]
    public void Pagume6_2011_Is_Sept11_2019()
    {
        var (y, m, d) = EthiopianCalendar.ToEthiopic(new DateTime(2019, 9, 11));
        Assert.Equal((2011, 13, 6), (y, m, d));
    }

    [Fact]
    public void DayBefore_NewYear_Is_Pagume5_2011()
    {
        // 2011 EC is a leap year -> Pagume has 6 days
        var (y, m, d) = EthiopianCalendar.ToEthiopic(new DateTime(2019, 9, 10));
        Assert.Equal((2011, 13, 5), (y, m, d));
    }

    [Fact]
    public void Meskerem1_2013_Is_Sept11_2020()
    {
        // EC 2012 is a leap year; its extra Pagume day coincides with
        // the Gregorian Feb 29, so ENY 2013 stays on Sept 11
        var (y, m, d) = EthiopianCalendar.ToEthiopic(new DateTime(2020, 9, 11));
        Assert.Equal((2013, 1, 1), (y, m, d));
    }

    [Fact]
    public void Meskerem1_2017_Is_Sept11_2024()
    {
        var (y, m, d) = EthiopianCalendar.ToEthiopic(new DateTime(2024, 9, 11));
        Assert.Equal((2017, 1, 1), (y, m, d));
    }

    [Fact]
    public void Meskerem1_2020_Is_Sept12_2027()
    {
        // EC 2019 is a leap year, so ENY 2020 starts Sept 12, not Sept 11
        var (y, m, d) = EthiopianCalendar.ToEthiopic(new DateTime(2027, 9, 12));
        Assert.Equal((2020, 1, 1), (y, m, d));
    }

    [Fact]
    public void MidYear_Date_Converts_Correctly()
    {
        // 1 Tikimt 2012 = 12 October 2019
        var (y, m, d) = EthiopianCalendar.ToEthiopic(new DateTime(2019, 10, 12));
        Assert.Equal((2012, 2, 1), (y, m, d));
    }

    [Fact]
    public void LeapYear_Pagume_Has_Six_Days()
    {
        // Leap years are ecYear % 4 == 3
        Assert.Equal(6, EthiopianCalendar.DaysInMonth(2011, 13));
        Assert.Equal(6, EthiopianCalendar.DaysInMonth(2015, 13));
        Assert.Equal(6, EthiopianCalendar.DaysInMonth(2019, 13));
        Assert.Equal(6, EthiopianCalendar.DaysInMonth(2023, 13));
        Assert.Equal(5, EthiopianCalendar.DaysInMonth(2012, 13));
        Assert.Equal(5, EthiopianCalendar.DaysInMonth(2020, 13));
    }

    // ---- Ethiopian clock (day starts 06:00 local = 12:00 ethio) ----

    [Theory]
    [InlineData(6, 0, "12:00 day")]
    [InlineData(7, 0, "1:00 day")]
    [InlineData(12, 0, "6:00 day")]
    [InlineData(18, 0, "12:00 night")]
    [InlineData(19, 30, "1:30 night")]
    [InlineData(0, 30, "6:30 night")]
    public void EthiopianClock_Offsets_By_Six_Hours(int hour, int minute, string expected)
    {
        var result = EthiopianCalendar.ToEthiopianClock(new DateTime(2020, 1, 1, hour, minute, 0));
        Assert.Equal(expected, result);
    }

    [Theory]
    [InlineData(2026, 12, 1, 11, 0, "8:00 day")]
    [InlineData(2026, 12, 4, 5, 0, "2:00 day")]
    [InlineData(2026, 12, 17, 1, 0, "10:00 night")]
    [InlineData(2026, 12, 1, 21, 0, "6:00 night")]
    public void EthiopianClock_FromUtc_Applies_Ethiopia_Offset(
        int year, int month, int day, int hour, int minute, string expected)
    {
        var utc = new DateTime(year, month, day, hour, minute, 0, DateTimeKind.Utc);
        Assert.Equal(expected, EthiopianCalendar.ToEthiopianClockFromUtc(utc));
    }

    // ---- Ethiopian date from UTC instants (Ethiopia is UTC+3) ----
    // Format is dd/MM/yyyy; Pagume is month 13. EC 2011 is a leap year,
    // so Pagume 2011 has 6 days (Sept 6-11, 2019); Meskerem 1, 2012 = Sept 12, 2019.

    [Theory]
    // Sept 11 2019 20:59 UTC -> Sept 11 23:59 Ethiopia -> Pagume 6, 2011
    [InlineData(2019, 9, 11, 20, 59, "06/13/2011")]
    // Sept 11 2019 21:00 UTC -> Sept 12 00:00 Ethiopia -> Meskerem 1, 2012
    [InlineData(2019, 9, 11, 21, 0, "01/01/2012")]
    // Sept 12 2019 20:59 UTC -> Sept 12 23:59 Ethiopia -> Meskerem 1, 2012
    [InlineData(2019, 9, 12, 20, 59, "01/01/2012")]
    // Sept 12 2019 21:00 UTC -> Sept 13 00:00 Ethiopia -> Meskerem 2, 2012
    [InlineData(2019, 9, 12, 21, 0, "02/01/2012")]
    public void EthiopianDate_Uses_UtcPlus3(
        int year, int month, int day, int hour, int minute, string expected)
    {
        var utc = new DateTime(year, month, day, hour, minute, 0, DateTimeKind.Utc);
        Assert.Equal(expected, EthiopianCalendar.ToEthiopianDate(utc));
    }
}
