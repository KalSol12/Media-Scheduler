// Ethiopian calendar (13 months x 30 days + Pagume) and Ethiopian clock
// (12-hour clock offset by 6 hours from local time) conversions.
// JDN arithmetic — exact port of backend Services/EthiopianCalendar.cs.

const EC_EPOCH_JDN = 1724221

export const ecMonthNames = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miyazya',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagume',
]

export const ecMonthNamesAm = [
  'መስከረም',
  'ጥቅምት',
  'ኅዳር',
  'ታኅሣሥ',
  'ጥር',
  'የካቲት',
  'መጋቢት',
  'ሚያዝያ',
  'ግንቦት',
  'ሰኔ',
  'ሐምሌ',
  'ነሐሴ',
  'ጳጉሜን',
]

export interface EcDate {
  year: number
  month: number
  day: number
}

export interface EcTime {
  hour: number // 1-12 (Ethiopian clock)
  minute: number // 0-59
  period: EcTimePeriod
}

export type EcTimePeriod = 'morning' | 'afternoon' | 'evening' | 'night'

export type EcTimePeriodLabels = Record<EcTimePeriod, string>

const defaultEcTimePeriodLabels: EcTimePeriodLabels = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
}

export const isEcLeapYear = (ecYear: number) => ecYear % 4 === 3

export function ecDaysInMonth(ecYear: number, ecMonth: number): number {
  if (ecMonth === 13) return isEcLeapYear(ecYear) ? 6 : 5
  return 30
}

// ---------- Julian Day Number helpers ----------

function toJdn(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12)
  const yy = y + 4800 - a
  const mm = m + 12 * a - 3
  return (
    d +
    Math.floor((153 * mm + 2) / 5) +
    365 * yy +
    Math.floor(yy / 4) -
    Math.floor(yy / 100) +
    Math.floor(yy / 400) -
    32045
  )
}

function meskerem1Jdn(ecYear: number): number {
  return EC_EPOCH_JDN + 365 * (ecYear - 1) + Math.floor(ecYear / 4)
}

function jdnToGregorian(jdn: number): { y: number; m: number; d: number } {
  const a = jdn + 32044
  const b = Math.floor((4 * a + 3) / 146097)
  const c = a - Math.floor((146097 * b) / 4)
  const d2 = Math.floor((4 * c + 3) / 1461)
  const e = c - Math.floor((1461 * d2) / 4)
  const m2 = Math.floor((5 * e + 2) / 153)
  const day = e - Math.floor((153 * m2 + 2) / 5) + 1
  const month = m2 + 3 - 12 * Math.floor(m2 / 10)
  const year = 100 * b + d2 - 4800 + Math.floor(m2 / 10)
  return { y: year, m: month, d: day }
}

/** Convert Gregorian date parts to Ethiopian (year, month, day). */
function toEthiopicDate(year: number, month: number, day: number): EcDate {
  const jdn = toJdn(year, month, day)
  let ecYear = Math.floor((jdn - EC_EPOCH_JDN) / 365) + 1
  while (meskerem1Jdn(ecYear + 1) <= jdn) ecYear++
  while (meskerem1Jdn(ecYear) > jdn) ecYear--

  const dayOfYear = jdn - meskerem1Jdn(ecYear) // 0-based
  if (dayOfYear < 360) {
    return { year: ecYear, month: Math.floor(dayOfYear / 30) + 1, day: (dayOfYear % 30) + 1 }
  }
  return { year: ecYear, month: 13, day: dayOfYear - 359 }
}

/** Convert a local Date to Ethiopian (year, month, day). */
export function toEthiopic(date: Date): EcDate {
  return toEthiopicDate(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

function parseEcDateLabel(label: string | null): EcDate | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(label ?? '')
  if (!match) return null

  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  if (year < 1 || month < 1 || month > 13 || day < 1 || day > ecDaysInMonth(year, month)) {
    return null
  }
  return { year, month, day }
}

/** Use the API's assigned Ethiopian date, falling back to the UTC timestamp. */
export function scheduleEcDate(iso: string, dateLabel: string | null): EcDate {
  const labeledDate = parseEcDateLabel(dateLabel)
  if (labeledDate) return labeledDate

  const instant = new Date(iso)
  const ethiopianTime = new Date(instant.getTime() + 3 * 60 * 60 * 1000)
  return toEthiopicDate(
    ethiopianTime.getUTCFullYear(),
    ethiopianTime.getUTCMonth() + 1,
    ethiopianTime.getUTCDate(),
  )
}

/** Convert an Ethiopian date to a local Date (Gregorian midnight). */
export function fromEthiopic(ec: EcDate): Date {
  const dayOfYear =
    ec.month === 13 ? 360 + (ec.day - 1) : (ec.month - 1) * 30 + (ec.day - 1)
  const jdn = meskerem1Jdn(ec.year) + dayOfYear
  const g = jdnToGregorian(jdn)
  return new Date(g.y, g.m - 1, g.d)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** "dd/MM/yyyy" */
export function ethiopianDate(date: Date): string {
  const ec = toEthiopic(date)
  return `${pad(ec.day)}/${pad(ec.month)}/${ec.year}`
}

/** "d Month yyyy" e.g. "11 Meskerem 2012" */
export function ethiopianDateLong(
  date: Date,
  monthNames: readonly string[] = ecMonthNames,
): string {
  const ec = toEthiopic(date)
  return `${ec.day} ${monthNames[ec.month - 1]} ${ec.year}`
}

/**
 * Ethiopian clock from a local Date: the day starts at 06:00 local
 * (= 12:00 ethio). Returns "h:mm <time-of-day>".
 */
function ecTimePeriod(date: Date): EcTimePeriod {
  const hour = date.getHours()
  if (hour < 6) return 'night'
  if (hour < 12) return 'morning'
  if (hour < 18) return 'afternoon'
  return 'evening'
}

export function ethiopianClock(
  date: Date,
  periodLabels: EcTimePeriodLabels = defaultEcTimePeriodLabels,
): string {
  const hour = date.getHours()
  let ethioHour = (hour + 6) % 12
  if (ethioHour === 0) ethioHour = 12
  return `${ethioHour}:${pad(date.getMinutes())} ${
    periodLabels[ecTimePeriod(date)]
  }`
}

/** Parse a legacy Ethiopian clock input in "h:mm AM/PM" format. */
export function parseEcClock(text: string): EcTime | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(text.trim())
  if (!m) return null
  const hour = Number(m[1])
  const firstHalf = m[3].toUpperCase() === 'AM'
  const firstClockCycle = hour === 12 || hour <= 5
  return {
    hour,
    minute: Number(m[2]),
    period: firstHalf
      ? firstClockCycle
        ? 'morning'
        : 'afternoon'
      : firstClockCycle
        ? 'evening'
        : 'night',
  }
}

/** Local Date -> Ethiopian clock time-of-day. */
export function localToEcTime(date: Date): EcTime {
  const eh = (date.getHours() + 6) % 12
  return {
    hour: eh === 0 ? 12 : eh,
    minute: date.getMinutes(),
    period: ecTimePeriod(date),
  }
}

/**
 * Combine an Ethiopian clock time with an EC calendar date into a local Date,
 * using the matching Western EAT period for each Ethiopian clock range.
 */
export function ecToLocalDateTime(ecDate: EcDate, ecTime: EcTime): Date {
  const base = fromEthiopic(ecDate)
  const h = ecTime.hour === 12 ? 0 : ecTime.hour
  const localHour =
    ecTime.period === 'morning'
      ? h + 6
      : ecTime.period === 'afternoon'
        ? h + 6
        : ecTime.period === 'evening'
          ? h + 18
          : h - 6
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    localHour,
    ecTime.minute,
  )
}

/**
 * Convert Ethiopian date/time to UTC timestamp (Ethiopia is UTC+3).
 * This ensures the backend receives the correct Ethiopian local time regardless
 * of the browser's timezone.
 */
export function ecToUtcDateTime(ecDate: EcDate, ecTime: EcTime): Date {
  const base = fromEthiopic(ecDate)
  const h = ecTime.hour === 12 ? 0 : ecTime.hour
  const ethiopianHour =
    ecTime.period === 'morning'
      ? h + 6
      : ecTime.period === 'afternoon'
        ? h + 6
        : ecTime.period === 'evening'
          ? h + 18
          : h - 6
  // Convert Ethiopian local time (UTC+3) to UTC by subtracting 3 hours
  const utcHour = ethiopianHour - 3
  return new Date(
    Date.UTC(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      utcHour,
      ecTime.minute,
      0,
      0
    )
  )
}

/** Monday-start weekday index (0=Mon .. 6=Sun) for a local Date. */
export const localWeekdayIndex = (d: Date) => (d.getDay() + 6) % 7

/** True when a schedule belongs to the given Ethiopian calendar day. */
export const sameEcDay = (
  iso: string,
  ec: EcDate,
  dateLabel: string | null = null,
) => {
  const d = scheduleEcDate(iso, dateLabel)
  return d.year === ec.year && d.month === ec.month && d.day === ec.day
}

const addDaysLocal = (d: Date, n: number) => {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

export const ecAddDays = (ec: EcDate, n: number): EcDate =>
  toEthiopic(addDaysLocal(fromEthiopic(ec), n))

/** Monday-start weekday index (0=Mon .. 6=Sun) for an EC date. */
export const ecWeekdayIndex = (ec: EcDate) =>
  (fromEthiopic(ec).getDay() + 6) % 7

export const ecWeekStart = (ec: EcDate) => ecAddDays(ec, -ecWeekdayIndex(ec))

export const ecAddMonths = (ec: EcDate, n: number): EcDate => {
  let { year, month } = ec
  month += n
  while (month > 13) {
    month -= 13
    year++
  }
  while (month < 1) {
    month += 13
    year--
  }
  return { year, month, day: Math.min(ec.day, ecDaysInMonth(year, month)) }
}

export const ecLabel = (
  ec: EcDate,
  monthNames: readonly string[] = ecMonthNames,
) => `${ec.day} ${monthNames[ec.month - 1]} ${ec.year}`

export const ecLabelShort = (ec: EcDate) =>
  `${ec.day}/${String(ec.month).padStart(2, '0')}/${ec.year}`

/** URL-safe EC date param: "YYYY-MM-DD". */
export const ecPathParam = (ec: EcDate) =>
  `${ec.year}-${String(ec.month).padStart(2, '0')}-${String(ec.day).padStart(2, '0')}`

/** Parse an "YYYY-MM-DD" EC path param back to an EcDate. */
export const parseEcPathParam = (param: string): EcDate | null => {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(param)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 13) return null
  if (day < 1 || day > ecDaysInMonth(year, month)) return null
  return { year, month, day }
}

/** Convenience: Ethiopian date + clock range for an ISO start/end pair. */
export function ethiopianRange(
  startIso: string,
  endIso: string,
  periodLabels: EcTimePeriodLabels = defaultEcTimePeriodLabels,
): string {
  const s = new Date(startIso)
  const e = new Date(endIso)
  return `${ethiopianClock(s, periodLabels)} – ${ethiopianClock(
    e,
    periodLabels,
  )}`
}
