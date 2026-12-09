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

export type EcTimePeriod = 'day' | 'night'

export type EcTimePeriodLabels = Record<EcTimePeriod, string>

const defaultEcTimePeriodLabels: EcTimePeriodLabels = {
  day: 'Day',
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

/** Ethiopia is UTC+3 year-round (Africa/Addis_Ababa). */
const ETHIOPIA_UTC_OFFSET_MS = 3 * 60 * 60 * 1000

/**
 * Today's Ethiopian calendar date, computed from the current UTC instant
 * shifted by Ethiopia's UTC+3 offset — independent of the browser timezone.
 */
export function ethiopianToday(): EcDate {
  const ethiopianTime = new Date(Date.now() + ETHIOPIA_UTC_OFFSET_MS)
  return toEthiopicDate(
    ethiopianTime.getUTCFullYear(),
    ethiopianTime.getUTCMonth() + 1,
    ethiopianTime.getUTCDate(),
  )
}

/**
 * Ethiopian date of a UTC instant, using UTC getters and the UTC+3 offset.
 * Use for API timestamps — never depends on the browser timezone.
 */
export function utcToEthiopic(utcDate: Date): EcDate {
  const ethiopianTime = new Date(utcDate.getTime() + ETHIOPIA_UTC_OFFSET_MS)
  return toEthiopicDate(
    ethiopianTime.getUTCFullYear(),
    ethiopianTime.getUTCMonth() + 1,
    ethiopianTime.getUTCDate(),
  )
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
  if (!Number.isFinite(instant.getTime())) return ethiopianToday()
  return utcToEthiopic(instant)
}

/** Convert an Ethiopian date to a UTC Date (Gregorian midnight). */
export function fromEthiopic(ec: EcDate): Date {
  const dayOfYear =
    ec.month === 13 ? 360 + (ec.day - 1) : (ec.month - 1) * 30 + (ec.day - 1)
  const jdn = meskerem1Jdn(ec.year) + dayOfYear
  const g = jdnToGregorian(jdn)
  return new Date(Date.UTC(g.y, g.m - 1, g.d))
}

const pad = (n: number) => String(n).padStart(2, '0')

export const ecDateApiLabel = (ec: EcDate) =>
  `${pad(ec.day)}/${pad(ec.month)}/${ec.year}`

/** Ethiopian local hour (0-23) for a UTC instant — UTC+3, timezone-independent. */
function utcToEthiopiaHour(utcDate: Date): number {
  return (utcDate.getUTCHours() + 3) % 24
}

function ethiopiaPeriod(localHour: number): EcTimePeriod {
  return localHour >= 6 && localHour < 18 ? 'day' : 'night'
}

/**
 * Ethiopian clock from a UTC instant. Day is 06:00-17:59 Ethiopia local;
 * night is 18:00-05:59. Returns "h:mm <day/night>".
 */
export function ethiopianClock(
  date: Date,
  periodLabels: EcTimePeriodLabels = defaultEcTimePeriodLabels,
): string {
  const localHour = utcToEthiopiaHour(date)
  let ethioHour = (localHour + 6) % 12
  if (ethioHour === 0) ethioHour = 12
  return `${ethioHour}:${pad(date.getUTCMinutes())} ${
    periodLabels[ethiopiaPeriod(localHour)]
  }`
}

/** Parse a legacy Ethiopian clock input in "h:mm AM/PM" format. */
export function parseEcClock(text: string): EcTime | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(text.trim())
  if (!m) return null
  const hour = Number(m[1])
  const firstHalf = m[3].toUpperCase() === 'AM'
  return {
    hour,
    minute: Number(m[2]),
    period: firstHalf ? 'day' : 'night',
  }
}

/**
 * UTC instant -> Ethiopian clock time-of-day, using UTC getters and the
 * UTC+3 offset. Independent of the browser timezone — use for API
 * timestamps when editing existing schedules.
 */
export function utcToEcTime(utcDate: Date): EcTime {
  const localHour = utcToEthiopiaHour(utcDate)
  const eh = (localHour + 6) % 12
  return {
    hour: eh === 0 ? 12 : eh,
    minute: utcDate.getUTCMinutes(),
    period: ethiopiaPeriod(localHour),
  }
}

/**
 * Convert Ethiopian date/time to UTC timestamp (Ethiopia is UTC+3).
 * This ensures the backend receives the correct Ethiopian local time regardless
 * of the browser's timezone.
 */
export function ecToUtcDateTime(ecDate: EcDate, ecTime: EcTime): Date {
  const base = fromEthiopic(ecDate)
  const localHour = ecTimeToLocalHour(ecTime)
  // Convert Ethiopian local time (UTC+3) to UTC by subtracting 3 hours
  const utcHour = localHour - 3
  return new Date(
    Date.UTC(
      base.getUTCFullYear(),
      base.getUTCMonth(),
      base.getUTCDate(),
      utcHour,
      ecTime.minute,
      0,
      0
    )
  )
}

function ecTimeToLocalHour(ecTime: EcTime): number {
  const hour = ecTime.hour === 12 ? 0 : ecTime.hour
  if (ecTime.period === 'day') return hour + 6
  if (ecTime.hour >= 6 && ecTime.hour < 12) return ecTime.hour - 6
  return hour + 18
}

/** Night hours progress from 12 through 11 across the midnight boundary. */
export function isEcNightRangeReversed(
  startTime: EcTime,
  endTime: EcTime,
): boolean {
  if (startTime.period !== 'night' || endTime.period !== 'night') return false
  const nightHourIndex = (hour: number) => (hour === 12 ? 0 : hour)
  return nightHourIndex(endTime.hour) < nightHourIndex(startTime.hour)
}

/**
 * Convert a selected Ethiopian date and clock range to UTC. Night hours 6-11
 * are after midnight on the selected date; roll the end into the next date
 * only when that range crosses midnight.
 */
export function ecTimeRangeToUtcDateTimes(
  ecDate: EcDate,
  startTime: EcTime,
  endTime: EcTime,
): { startUtc: Date; endUtc: Date } {
  const startUtc = ecToUtcDateTime(ecDate, startTime)
  const endUtc = ecToUtcDateTime(ecDate, endTime)
  const endIsAfterMidnight =
    endTime.period === 'night' && endTime.hour >= 6 && endTime.hour < 12
  if (endUtc < startUtc && endIsAfterMidnight) {
    endUtc.setUTCDate(endUtc.getUTCDate() + 1)
  }
  return { startUtc, endUtc }
}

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
