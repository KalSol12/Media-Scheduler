import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  getCameramanReservationsRange,
  getEmployees,
  getLocations,
  getPrograms,
  getSchedules,
} from '../api/client'
import {
  PersonnelRole,
  ScheduleStatus,
  type CameramanReservation,
  type Employee,
  type Location,
  type MediaProgram,
  type DailyScheduleEntryDto,
} from '../api/types'
import { cameramanNames, reporterNames } from '../utils/personnel'
import {
  ecAddDays,
  ecAddMonths,
  ecDaysInMonth,
  ecLabelShort,
  ecPathParam,
  ecWeekStart,
  ecWeekdayIndex,
  ethiopianClock,
  ethiopianRange,
  ethiopianToday,
  fromEthiopic,
  sameEcDay,
  type EcDate,
  type EcTimePeriodLabels,
} from '../utils/ethiopian'
import ScheduleDetailsModal from './ScheduleDetailsModal'
import { FilterDropdown, type FilterOption } from './schedulePickers'

type View = 'week' | 'month' | 'year'

const statusTone: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status-draft',
  [ScheduleStatus.Pending]: 'status-pending',
  [ScheduleStatus.Approved]: 'status-approved',
  [ScheduleStatus.Rejected]: 'status-rejected',
  [ScheduleStatus.Withdrawn]: 'status-withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status-changes',
}

const reserveTone = 'status-reserve'

// Reservation windows are stored in UTC (Ethiopia runs on UTC+3 year-round).
const ETHIOPIA_UTC_OFFSET_MS = 3 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const statusKey: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status.draft',
  [ScheduleStatus.Pending]: 'status.pending',
  [ScheduleStatus.Approved]: 'status.approved',
  [ScheduleStatus.Rejected]: 'status.rejected',
  [ScheduleStatus.Withdrawn]: 'status.withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status.changesRequested',
}

function Chip({
  s,
  compact,
  onClick,
}: {
  s: DailyScheduleEntryDto
  compact?: boolean
  onClick?: () => void
}) {
  const { t } = useTranslation()
  const timePeriodLabels: EcTimePeriodLabels = {
    day: t('timePeriods.day'),
    night: t('timePeriods.night'),
  }
  const reporters = reporterNames(s)
  const cameramen = cameramanNames(s)
  const clock = ethiopianClock(new Date(s.startTime), timePeriodLabels)
  const isReserve = s.isReserve
  const tone = isReserve ? reserveTone : statusTone[s.status] ?? 'status-draft'
  // A reserve placeholder has no program; label it ተጠባባቂ instead of #null.
  const programLabel = isReserve
    ? t('schedules.reserve')
    : s.programTitle ?? `#${s.programId}`
  const label = `${isReserve ? `(${t('schedules.reserve')}) ` : ''}${s.programTitle ?? ''} ${ethiopianRange(
    s.startTime,
    s.endTime,
    timePeriodLabels,
  )} | ${statusKey[s.status] ? t(statusKey[s.status]) : s.status} | R: ${
    reporters || '—'
  } C: ${cameramen || '—'}`

  if (onClick) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
        className={`calendar-event calendar-event--btn ${tone}`}
        title={label}
      >
        <strong>{clock}</strong>{' '}
        {compact ? (
          <span className="truncate">{programLabel}</span>
        ) : (
          <span>{programLabel}</span>
        )}
      </button>
    )
  }

  return (
    <div
      className={`calendar-event ${tone}`}
      title={label}
    >
      <strong>{clock}</strong>{' '}
      {compact ? (
        <span className="truncate">{s.programTitle ?? `#${s.programId}`}</span>
      ) : (
        <span>{s.programTitle ?? `#${s.programId}`}</span>
      )}
    </div>
  )
}

function ReserveChip({
  r,
  compact,
}: {
  r: CameramanReservation
  compact?: boolean
}) {
  const { t } = useTranslation()
  const name = r.employeeName ?? `#${r.employeeId}`
  const label = `${t('cameramanReservations.standby')}: ${name}${
    r.notes ? ` — ${r.notes}` : ''
  }`
  return (
    <div className="calendar-event status-reserve" title={label}>
      <strong>{t('cameramanReservations.standby')}</strong>{' '}
      {compact ? <span className="truncate">{name}</span> : <span>{name}</span>}
    </div>
  )
}

function FilterIcon({
  name,
}: {
  name: 'filter' | 'program' | 'location' | 'reporter' | 'cameraman' | 'director' | 'status'
}) {
  const strokeProps = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }

  return (
    <svg width="15" height="15" viewBox="0 0 20 20" {...strokeProps} aria-hidden="true">
      {name === 'filter' && (
        <>
          <path d="M3.5 5.5h13M6 10h8M8.5 14.5h3" />
        </>
      )}
      {name === 'program' && (
        <>
          <rect x="3.2" y="4.2" width="13.6" height="11.6" rx="2.6" />
          <path d="m8.4 7.8 3.8 2.2-3.8 2.2V7.8Z" />
        </>
      )}
      {name === 'location' && (
        <>
          <path d="M10 16.8s-4.8-4.2-4.8-8a4.8 4.8 0 0 1 9.6 0c0 3.8-4.8 8-4.8 8Z" />
          <circle cx="10" cy="8.8" r="1.8" />
        </>
      )}
      {name === 'reporter' && (
        <>
          <circle cx="10" cy="7.6" r="2.8" />
          <path d="M4.8 16.2a5.2 5.2 0 0 1 10.4 0" />
        </>
      )}
      {name === 'cameraman' && (
        <>
          <rect x="3" y="6.6" width="10.4" height="8.4" rx="2.2" />
          <path d="m13.4 9.4 3.6-1.8v6.4l-3.6-1.8" />
        </>
      )}
      {name === 'director' && (
        <>
          <path d="m10 3.4 1.9 4.4 4.7.5-3.5 3.2.9 4.7L10 13.9l-4 2.3.9-4.7-3.5-3.2 4.7-.5L10 3.4Z" />
        </>
      )}
      {name === 'status' && (
        <>
          <circle cx="10" cy="10" r="6" />
          <circle cx="10" cy="10" r="1.7" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  )
}

export default function ScheduleCalendar({
  title,
  showContentFilters = true,
  readOnly = false,
}: {
  title: string
  description?: string
  showContentFilters?: boolean
  readOnly?: boolean
}) {
  const { t } = useTranslation()
  const timePeriodLabels: EcTimePeriodLabels = {
    day: t('timePeriods.day'),
    night: t('timePeriods.night'),
  }
  const [view, setView] = useState<View>('week')
  const [todayEc] = useState<EcDate>(() => ethiopianToday())
  const [cursor, setCursor] = useState<EcDate>(() => todayEc)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerDate, setPickerDate] = useState<EcDate>(() => cursor)
  const [pickerMode, setPickerMode] = useState<'days' | 'months' | 'years'>('days')
  const pickerRef = useRef<HTMLDivElement>(null)
  const [viewing, setViewing] = useState<DailyScheduleEntryDto | null>(null)
  const [schedules, setSchedules] = useState<DailyScheduleEntryDto[]>([])
  const [reservations, setReservations] = useState<CameramanReservation[]>([])
  const [programs, setPrograms] = useState<MediaProgram[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [fProgram, setFProgram] = useState('')
  const [fLocation, setFLocation] = useState('')
  const [fReporter, setFReporter] = useState('')
  const [fCameraman, setFCameraman] = useState('')
  const [fDirector, setFDirector] = useState('')
  const [fStatus, setFStatus] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [s, p, l, e] = await Promise.all([
        getSchedules(),
        getPrograms(),
        getLocations(),
        getEmployees(),
      ])
      setSchedules(s)
      setPrograms(p)
      setLocations(l)
      setEmployees(e)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!pickerOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [pickerOpen])

  const openPicker = () => {
    setPickerDate(cursor)
    setPickerMode(view === 'year' ? 'years' : 'days')
    setPickerOpen((open) => !open)
  }

  const personnelName = (s: DailyScheduleEntryDto, role: number) =>
    s.personnel.find((p) => p.role === role)?.employeeName ?? ''

  const filtered = useMemo(
    () =>
      schedules.filter((s) => {
        // Only show Pending and Approved schedules on calendar
        if (s.status !== ScheduleStatus.Pending && s.status !== ScheduleStatus.Approved) return false
        if (fProgram && s.programId !== Number(fProgram)) return false
        if (fLocation && s.locationId !== Number(fLocation)) return false
        if (fStatus && s.status !== Number(fStatus)) return false
        if (fReporter) {
          const names = personnelName(s, PersonnelRole.Reporter)
          const emp = employees.find((e) => e.id === Number(fReporter))
          if (!emp || names !== emp.fullName) return false
        }
        if (fCameraman) {
          const names = personnelName(s, PersonnelRole.Cameraman)
          const emp = employees.find((e) => e.id === Number(fCameraman))
          if (!emp || names !== emp.fullName) return false
        }
        if (fDirector) {
          const names = personnelName(s, PersonnelRole.Director)
          const emp = employees.find((e) => e.id === Number(fDirector))
          if (!emp || names !== emp.fullName) return false
        }
        return true
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schedules, fProgram, fLocation, fStatus, fReporter, fCameraman, fDirector, employees],
  )

  const programOptions = useMemo<FilterOption[]>(
    () => programs.map((p) => ({ value: String(p.id), label: p.title })),
    [programs],
  )

  const locationOptions = useMemo<FilterOption[]>(
    () => locations.map((l) => ({ value: String(l.id), label: l.locationName })),
    [locations],
  )

  const employeeOptions = useMemo<FilterOption[]>(
    () => employees.map((e) => ({ value: String(e.id), label: e.fullName })),
    [employees],
  )

  const statusOptions = useMemo<FilterOption[]>(
    () =>
      Object.keys(statusKey).map((v) => ({
        value: v,
        label: t(statusKey[Number(v)]),
      })),
    [t],
  )

  const activeFilterCount = [
    fProgram,
    fLocation,
    fReporter,
    fCameraman,
    fDirector,
    fStatus,
  ].filter(Boolean).length

  const clearFilters = () => {
    setFProgram('')
    setFLocation('')
    setFReporter('')
    setFCameraman('')
    setFDirector('')
    setFStatus('')
  }

  const onDate = (ec: EcDate) => {
    return filtered
      .filter((s) => sameEcDay(s.startTime, ec, s.ethiopianDate))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
  }

  const navigate = (dir: 1 | -1) => {
    setCursor((c) => {
      if (view === 'week') return ecAddDays(c, dir * 7)
      if (view === 'year') {
        const nextYear = c.year + dir
        return {
          year: nextYear,
          month: c.month,
          day: Math.min(c.day, ecDaysInMonth(nextYear, c.month)),
        }
      }
      return ecAddMonths(c, dir)
    })
  }

  const isToday = (ec: EcDate) =>
    ec.year === todayEc.year &&
    ec.month === todayEc.month &&
    ec.day === todayEc.day

  const weekdaysShort = t('calendar.weekdaysShort', {
    returnObjects: true,
  }) as string[]

  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]

  const monthNames = t('calendar.months', {
    returnObjects: true,
  }) as string[]

  // Week view: 7 EC days starting Monday of cursor's week
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        ecAddDays(ecWeekStart(cursor), i),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cursor],
  )

  const weekStart = weekDays[0]
  const weekEnd = weekDays[6]

  // Days currently on screen — drives which reservations we fetch. Null in the
  // year view, where day cells are too small to list cameramen.
  const visibleRange = useMemo(() => {
    let first: EcDate | null = null
    let last: EcDate | null = null
    if (view === 'week') {
      first = ecWeekStart(cursor)
      last = ecAddDays(first, 6)
    } else if (view === 'month') {
      first = { year: cursor.year, month: cursor.month, day: 1 }
      last = {
        year: cursor.year,
        month: cursor.month,
        day: ecDaysInMonth(cursor.year, cursor.month),
      }
    }
    if (!first || !last) return null
    const start = new Date(fromEthiopic(first).getTime() - ETHIOPIA_UTC_OFFSET_MS)
    const end = new Date(fromEthiopic(last).getTime() - ETHIOPIA_UTC_OFFSET_MS + DAY_MS)
    return { start: start.toISOString(), end: end.toISOString() }
  }, [view, cursor])

  const rangeStart = visibleRange?.start ?? null
  const rangeEnd = visibleRange?.end ?? null

  useEffect(() => {
    if (!rangeStart || !rangeEnd) {
      setReservations([])
      return
    }
    let cancelled = false
    getCameramanReservationsRange(rangeStart, rangeEnd)
      .then((data) => {
        if (!cancelled) setReservations(data)
      })
      .catch(() => {
        if (!cancelled) setReservations([])
      })
    return () => {
      cancelled = true
    }
  }, [rangeStart, rangeEnd])

  // Reserved cameramen still free for the day — once assigned to a program they
  // are dropped from the ተጠባባቂ list and appear as that program's cameraman.
  const dayReservations = useCallback(
    (ec: EcDate) =>
      reservations.filter(
        (r) =>
          !r.isAssigned &&
          r.ecYear === ec.year &&
          r.ecMonth === ec.month &&
          r.ecDay === ec.day,
      ),
    [reservations],
  )

  const periodPrimary =
    view === 'year'
      ? String(cursor.year)
      : view === 'week'
        ? weekStart.month === weekEnd.month
          ? `${monthNames[weekStart.month - 1]} ${weekStart.day} – ${weekEnd.day}`
          : `${monthNames[weekStart.month - 1].slice(0, 3)} ${weekStart.day} – ${monthNames[weekEnd.month - 1].slice(0, 3)} ${weekEnd.day}`
        : monthNames[cursor.month - 1]

  const periodYear =
    view === 'year' ? '' : String(view === 'week' ? weekEnd.year : cursor.year)

  // Month view: Ethiopian month grid — 30 days (+Pagume 5/6), Monday start
  const monthCells = useMemo(() => {
    const days = ecDaysInMonth(cursor.year, cursor.month)
    const offset = ecWeekdayIndex({ year: cursor.year, month: cursor.month, day: 1 })
    const cells: (EcDate | null)[] = Array(offset).fill(null)
    for (let d = 1; d <= days; d++)
      cells.push({ year: cursor.year, month: cursor.month, day: d })
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [cursor])

  // Compact mobile month grid (leading/trailing outside days included)
  const mobileMonthCells = useMemo(() => {
    const daysInCurrent = ecDaysInMonth(cursor.year, cursor.month)
    const offset = ecWeekdayIndex({ year: cursor.year, month: cursor.month, day: 1 })
    const prevMonth = ecAddMonths({ year: cursor.year, month: cursor.month, day: 1 }, -1)
    const prevDays = ecDaysInMonth(prevMonth.year, prevMonth.month)
    const nextMonth = ecAddMonths({ year: cursor.year, month: cursor.month, day: 1 }, 1)

    const cells: { ec: EcDate; outside: boolean }[] = []
    for (let i = offset - 1; i >= 0; i--) {
      cells.push({
        ec: { year: prevMonth.year, month: prevMonth.month, day: prevDays - i },
        outside: true,
      })
    }
    for (let d = 1; d <= daysInCurrent; d++) {
      cells.push({
        ec: { year: cursor.year, month: cursor.month, day: d },
        outside: false,
      })
    }
    let nextDay = 1
    while (cells.length % 7 !== 0) {
      cells.push({
        ec: { year: nextMonth.year, month: nextMonth.month, day: nextDay++ },
        outside: true,
      })
    }
    return cells
  }, [cursor.year, cursor.month])

  // Mini-calendar grid for the header dropdown (42 cells / 6 weeks max, Monday start)
  const miniCalCells = useMemo(() => {
    const daysInCurrent = ecDaysInMonth(pickerDate.year, pickerDate.month)
    const offset = ecWeekdayIndex({
      year: pickerDate.year,
      month: pickerDate.month,
      day: 1,
    })
    const prevMonth = ecAddMonths({ year: pickerDate.year, month: pickerDate.month, day: 1 }, -1)
    const prevDays = ecDaysInMonth(prevMonth.year, prevMonth.month)
    const nextMonth = ecAddMonths({ year: pickerDate.year, month: pickerDate.month, day: 1 }, 1)

    const cells: { ec: EcDate; outside: boolean }[] = []
    for (let i = offset - 1; i >= 0; i--) {
      cells.push({
        ec: { year: prevMonth.year, month: prevMonth.month, day: prevDays - i },
        outside: true,
      })
    }
    for (let d = 1; d <= daysInCurrent; d++) {
      cells.push({
        ec: { year: pickerDate.year, month: pickerDate.month, day: d },
        outside: false,
      })
    }
    let nextDay = 1
    while (cells.length % 7 !== 0) {
      cells.push({
        ec: { year: nextMonth.year, month: nextMonth.month, day: nextDay++ },
        outside: true,
      })
    }
    return cells
  }, [pickerDate.year, pickerDate.month])

  const yearBlockStart = Math.floor((pickerDate.year - 1) / 12) * 12 + 1
  const miniYearGrid = Array.from({ length: 12 }, (_, i) => yearBlockStart + i)

  const sameDate = (a: EcDate, b: EcDate) =>
    a.year === b.year && a.month === b.month && a.day === b.day

  const isInSelectedWeek = (ec: EcDate) =>
    view === 'week' && weekDays.some((w) => sameDate(w, ec))

  const stepPicker = (dir: -1 | 1) => {
    setPickerDate((d) => {
      if (pickerMode === 'years') return { ...d, year: d.year + dir * 12 }
      if (pickerMode === 'months') return { ...d, year: d.year + dir }
      return ecAddMonths(d, dir)
    })
  }

  return (
    <div className="calendar-page">
      <header className="calendar-header surface-card" aria-label={title}>
        <div className="calendar-header-left" data-view={view}>
          <div className="calendar-picker-wrap" ref={pickerRef}>
            <button
              type="button"
              className="calendar-period-trigger"
              onClick={openPicker}
              aria-expanded={pickerOpen}
              aria-haspopup="dialog"
              title={view === 'year' ? String(cursor.year) : `${monthNames[cursor.month - 1]} ${cursor.year}`}
            >
              <span className="calendar-period-month">{periodPrimary}</span>
              {periodYear !== '' && <span className="calendar-period-year">{periodYear}</span>}
              <span className="calendar-ec-badge">{t('calendar.era')}</span>
              <svg
                className={`calendar-period-chevron ${pickerOpen ? 'is-open' : ''}`}
                width="16"
                height="16"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M6 8l4 4 4-4"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            {pickerOpen && (
              <div
                className="calendar-picker-popover mini-cal"
                role="dialog"
                aria-label={`${t('schedules.ecMonth')} / ${t('schedules.ecYear')}`}
              >
                <div className="mini-cal-header">
                  <button
                    type="button"
                    className="calendar-icon-btn"
                    onClick={() => stepPicker(-1)}
                    aria-label={t('common.previous')}
                  >
                    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="M12.5 5L7.5 10l5 5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>

                  <div className="mini-cal-title-group">
                    {pickerMode === 'days' && (
                      <button
                        type="button"
                        className="mini-cal-title-btn"
                        onClick={() => setPickerMode('months')}
                        aria-label={t('schedules.ecMonth')}
                      >
                        {monthNames[pickerDate.month - 1]}
                      </button>
                    )}
                    {pickerMode !== 'years' ? (
                      <button
                        type="button"
                        className={`mini-cal-title-btn ${pickerMode === 'days' ? 'is-year' : ''}`}
                        onClick={() => setPickerMode('years')}
                        aria-label={t('schedules.ecYear')}
                      >
                        {pickerDate.year}
                      </button>
                    ) : (
                      <span className="mini-cal-range-label">
                        {yearBlockStart} – {yearBlockStart + 11}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="calendar-icon-btn"
                    onClick={() => stepPicker(1)}
                    aria-label={t('common.next')}
                  >
                    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                      <path d="M7.5 5l5 5-5 5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>

                {pickerMode === 'days' && (
                  <>
                    <div className="mini-cal-weekdays" aria-hidden="true">
                      {weekdaysShort.map((w) => (
                        <span key={w} className="mini-cal-weekday">
                          {w.slice(0, 2)}
                        </span>
                      ))}
                    </div>
                    <div className="mini-cal-days-grid">
                      {miniCalCells.map(({ ec, outside }) => {
                        const selected = sameDate(ec, cursor)
                        const today = isToday(ec)
                        const inWeek = isInSelectedWeek(ec)
                        return (
                          <button
                            key={`${ec.year}-${ec.month}-${ec.day}`}
                            type="button"
                            className={[
                              'mini-cal-day-btn',
                              outside ? 'is-outside' : '',
                              inWeek ? 'is-in-week' : '',
                              today ? 'is-today' : '',
                              selected ? 'is-selected' : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            onClick={() => {
                              setCursor(ec)
                              setPickerOpen(false)
                            }}
                            aria-label={ecLabelShort(ec)}
                            aria-pressed={selected}
                          >
                            {ec.day}
                          </button>
                        )
                      })}
                    </div>
                  </>
                )}

                {pickerMode === 'months' && (
                  <div className="calendar-picker-months">
                    {monthNames.map((name, i) => {
                      const monthNum = i + 1
                      const isSelected =
                        pickerDate.year === cursor.year && monthNum === cursor.month
                      const isCurrent =
                        pickerDate.year === todayEc.year && monthNum === todayEc.month
                      return (
                        <button
                          key={name}
                          type="button"
                          className={`calendar-picker-month-btn ${isSelected ? 'is-selected' : ''} ${isCurrent ? 'is-current' : ''}`}
                          onClick={() => {
                            setPickerDate((d) => ({
                              year: d.year,
                              month: monthNum,
                              day: Math.min(d.day, ecDaysInMonth(d.year, monthNum)),
                            }))
                            setPickerMode('days')
                          }}
                        >
                          {name}
                        </button>
                      )
                    })}
                  </div>
                )}

                {pickerMode === 'years' && (
                  <div className="mini-cal-years-grid">
                    {miniYearGrid.map((y) => {
                      const isSelected = y === cursor.year
                      const isCurrent = y === todayEc.year
                      return (
                        <button
                          key={y}
                          type="button"
                          className={`calendar-picker-month-btn ${isSelected ? 'is-selected' : ''} ${isCurrent ? 'is-current' : ''}`}
                          onClick={() => {
                            setPickerDate((d) => ({
                              ...d,
                              year: y,
                              day: Math.min(d.day, ecDaysInMonth(y, d.month)),
                            }))
                            setPickerMode('months')
                          }}
                        >
                          {y}
                        </button>
                      )
                    })}
                  </div>
                )}

                <div className="mini-cal-footer">
                  <button
                    type="button"
                    className="mini-cal-footer-btn"
                    onClick={() => {
                      setCursor(todayEc)
                      setPickerOpen(false)
                    }}
                  >
                    {t('common.today')}
                  </button>

                  {pickerMode === 'days' &&
                  (pickerDate.year !== cursor.year || pickerDate.month !== cursor.month) ? (
                    <button
                      type="button"
                      className="mini-cal-footer-btn is-primary"
                      onClick={() => {
                        setCursor({
                          year: pickerDate.year,
                          month: pickerDate.month,
                          day: Math.min(
                            cursor.day,
                            ecDaysInMonth(pickerDate.year, pickerDate.month),
                          ),
                        })
                        setPickerOpen(false)
                      }}
                    >
                      {monthNames[pickerDate.month - 1]} {pickerDate.year}
                    </button>
                  ) : pickerMode !== 'days' ? (
                    <button
                      type="button"
                      className="mini-cal-footer-btn"
                      onClick={() => setPickerMode('days')}
                    >
                      {t('common.back')}
                    </button>
                  ) : null}
                </div>
              </div>
            )}
          </div>

        </div>

        <div className="calendar-header-right">
          <button
            type="button"
            className="calendar-icon-btn"
            onClick={() => navigate(-1)}
            aria-label={t('common.previous')}
          >
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M12.5 5L7.5 10l5 5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div className="calendar-view-toggle" role="group" aria-label={title}>
            {(['week', 'month', 'year'] as View[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                aria-pressed={view === v}
                className={`calendar-view-button ${view === v ? 'is-active' : ''}`}
              >
                {t(`calendar.${v}`)}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="calendar-icon-btn"
            onClick={() => navigate(1)}
            aria-label={t('common.next')}
          >
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M7.5 5l5 5-5 5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {showContentFilters && (
            <button
              type="button"
              className={`calendar-mobile-filter-btn ${mobileFiltersOpen || activeFilterCount > 0 ? 'is-active' : ''}`}
              onClick={() => setMobileFiltersOpen((open) => !open)}
              aria-expanded={mobileFiltersOpen}
              aria-controls="calendar-filters"
            >
              <FilterIcon name="filter" />
              <span>{t('calendar.filters')}</span>
              {activeFilterCount > 0 && (
                <span className="calendar-mobile-filter-count">
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}
        </div>
      </header>

      {showContentFilters && (
        <div
          id="calendar-filters"
          className={`calendar-filters surface-card ${mobileFiltersOpen ? 'is-mobile-open' : ''}`}
        >
          <div className="calendar-filters-heading">
            <span className="calendar-filters-title">{t('calendar.filters')}</span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="calendar-filters-clear"
                onClick={clearFilters}
              >
                <span aria-hidden="true">×</span>
                {t('calendar.clearFilters')}
              </button>
            )}
          </div>
          <div className="calendar-filters-grid">
            <FilterDropdown
              label={t('calendar.filterProgram')}
              icon={<FilterIcon name="program" />}
              value={fProgram}
              options={programOptions}
              allLabel={t('calendar.allPrograms')}
              onChange={setFProgram}
            />
            <FilterDropdown
              label={t('calendar.filterLocation')}
              icon={<FilterIcon name="location" />}
              value={fLocation}
              options={locationOptions}
              allLabel={t('calendar.allLocations')}
              onChange={setFLocation}
            />
            <FilterDropdown
              label={t('calendar.filterReporter')}
              icon={<FilterIcon name="reporter" />}
              value={fReporter}
              options={employeeOptions}
              allLabel={t('calendar.allReporters')}
              onChange={setFReporter}
            />
            <FilterDropdown
              label={t('calendar.filterCameraman')}
              icon={<FilterIcon name="cameraman" />}
              value={fCameraman}
              options={employeeOptions}
              allLabel={t('calendar.allCameramen')}
              onChange={setFCameraman}
            />
            <FilterDropdown
              label={t('calendar.filterDirector')}
              icon={<FilterIcon name="director" />}
              value={fDirector}
              options={employeeOptions}
              allLabel={t('calendar.allDirectors')}
              onChange={setFDirector}
            />
            <FilterDropdown
              label={t('calendar.filterStatus')}
              icon={<FilterIcon name="status" />}
              value={fStatus}
              options={statusOptions}
              allLabel={t('calendar.allStatuses')}
              onChange={setFStatus}
            />
          </div>
        </div>
      )}

      {error && <div role="alert" className="app-alert app-alert--error">{error}</div>}

      {loading ? (
        <div className="calendar-loading">{t('common.loading')}</div>
      ) : view === 'year' ? (
        <div className="calendar-year-grid">
          {monthNames.map((monthName, idx) => {
            const monthNum = idx + 1
            const days = ecDaysInMonth(cursor.year, monthNum)
            const offset = ecWeekdayIndex({ year: cursor.year, month: monthNum, day: 1 })
            const cells: (EcDate | null)[] = Array(offset).fill(null)
            let monthEventCount = 0
            for (let d = 1; d <= days; d++) {
              const ec = { year: cursor.year, month: monthNum, day: d }
              cells.push(ec)
              monthEventCount += onDate(ec).length
            }
            const isCurrentMonth = cursor.year === todayEc.year && monthNum === todayEc.month
            const isSelectedMonth = monthNum === cursor.month
            return (
              <section
                key={monthName}
                className={`calendar-year-card surface-card ${isSelectedMonth ? 'is-selected' : ''}`}
              >
                <button
                  type="button"
                  className="calendar-year-card-header"
                  onClick={() => {
                    setCursor((c) => ({
                      year: c.year,
                      month: monthNum,
                      day: Math.min(c.day, days),
                    }))
                    setView('month')
                  }}
                >
                  <span className={`calendar-year-month-name ${isCurrentMonth ? 'is-today' : ''}`}>
                    {monthName}
                  </span>
                  {monthEventCount > 0 && (
                    <span className="calendar-year-count">{monthEventCount}</span>
                  )}
                </button>
                <div className="calendar-year-weekdays" aria-hidden="true">
                  {weekdaysShort.map((w) => (
                    <span key={w} className="calendar-year-weekday">
                      {w.slice(0, 2)}
                    </span>
                  ))}
                </div>
                <div className="calendar-year-days">
                  {cells.map((ec, cellIdx) => {
                    if (!ec) {
                      return <span key={`empty-${monthNum}-${cellIdx}`} className="calendar-year-day is-empty" />
                    }
                    const items = onDate(ec)
                    const today = isToday(ec)
                    const selected = sameDate(ec, cursor)
                    const classes = [
                      'calendar-year-day',
                      today ? 'is-today' : '',
                      selected ? 'is-selected' : '',
                      items.length > 0 ? 'has-events' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')

                    if (readOnly) {
                      return (
                        <button
                          key={ecLabelShort(ec)}
                          type="button"
                          onClick={() => {
                            setCursor(ec)
                            setView('month')
                          }}
                          className={classes}
                          title={items.length > 0 ? `${ecLabelShort(ec)} (${items.length})` : ecLabelShort(ec)}
                        >
                          <span>{ec.day}</span>
                          {items.length > 0 && <span className="calendar-year-dot" aria-hidden="true" />}
                        </button>
                      )
                    }

                    return (
                      <Link
                        key={ecLabelShort(ec)}
                        to={`/schedule/day/${ecPathParam(ec)}`}
                        className={classes}
                        title={items.length > 0 ? `${ecLabelShort(ec)} (${items.length})` : ecLabelShort(ec)}
                      >
                        <span>{ec.day}</span>
                        {items.length > 0 && <span className="calendar-year-dot" aria-hidden="true" />}
                      </Link>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      ) : view === 'week' ? (
        <div className="calendar-week-scroll">
          <div className="calendar-week-grid">
          {weekDays.map((d) => {
            const today = isToday(d)
            const selected = sameDate(d, cursor)
            const dayItems = onDate(d)
            const content = (
              <>
                <div className={`calendar-week-card-title ${today ? 'is-today' : ''} ${selected ? 'is-selected' : ''}`}>
                  {weekdaysShort[ecWeekdayIndex(d)]} {d.day}{' '}
                  {monthNames[d.month - 1]}
                  {d.year !== cursor.year ? ` ${d.year}` : ''}
                </div>
                <div className="space-y-1">
                  {dayItems.map((s) => (
                    <Chip
                      key={s.id}
                      s={s}
                      compact
                      onClick={readOnly ? () => setViewing(s) : undefined}
                    />
                  ))}
                  {dayReservations(d).map((r) => (
                    <ReserveChip key={`res-${r.id}`} r={r} compact />
                  ))}
                </div>
              </>
            )
            if (readOnly) {
              return (
                <div
                  key={ecLabelShort(d)}
                  onClick={() => setCursor(d)}
                  className={`calendar-week-card is-readonly ${selected ? 'is-selected' : ''}`}
                >
                  {content}
                </div>
              )
            }
            return (
              <Link
                key={ecLabelShort(d)}
                to={`/schedule/day/${ecPathParam(d)}`}
                className={`calendar-week-card ${selected ? 'is-selected' : ''}`}
              >
                {content}
              </Link>
            )
          })}
          </div>
        </div>
      ) : (
        <>
          <div className="calendar-mobile-month">
            <div className="surface-card calendar-mobile-card">
              <div className="calendar-mobile-weekdays">
                {weekdaysShort.map((d) => (
                  <div key={d} className="calendar-mobile-weekday">
                    {d.slice(0, 2)}
                  </div>
                ))}
              </div>
              <div className="calendar-mobile-grid">
                {mobileMonthCells.map(({ ec, outside }) => {
                  const items = onDate(ec)
                  const today = isToday(ec)
                  const selected = sameDate(ec, cursor)
                  const uniqueStatuses = Array.from(new Set(items.map((s) => s.isReserve ? 'reserve' : s.status))).slice(0, 3)
                  return (
                    <button
                      key={`mob-${ecLabelShort(ec)}`}
                      type="button"
                      onClick={() => setCursor(ec)}
                      aria-label={ecLabelShort(ec)}
                      aria-current={selected ? 'date' : undefined}
                      className={[
                        'calendar-mobile-day',
                        outside ? 'is-outside' : '',
                        today ? 'is-today' : '',
                        selected ? 'is-selected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <span className="calendar-mobile-day-num">{ec.day}</span>
                      {uniqueStatuses.length > 0 && (
                        <span className="calendar-mobile-dots" aria-hidden="true">
                          {uniqueStatuses.map((status) => (
                            <span
                              key={status}
                              className={`calendar-mobile-dot ${status === 'reserve' ? reserveTone : statusTone[Number(status)] ?? 'status-draft'}`}
                            />
                          ))}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="calendar-mobile-legend">
                {Object.keys(statusKey).map((v) => (
                  <span key={v} className="calendar-mobile-legend-item">
                    <span className={`calendar-mobile-legend-bar ${statusTone[Number(v)]}`} />
                    <span>{t(statusKey[Number(v)])}</span>
                  </span>
                ))}
                <span className="calendar-mobile-legend-item">
                  <span className={`calendar-mobile-legend-bar ${reserveTone}`} />
                  <span>{t('schedules.reserve')}</span>
                </span>
              </div>
            </div>

            {(() => {
              const selectedDayItems = onDate(cursor)
              const selectedDayReservations = dayReservations(cursor)
              return (
                <section className="calendar-mobile-agenda surface-card" aria-label={ecLabelShort(cursor)}>
                  <div className="calendar-mobile-agenda-header">
                    <div className="calendar-mobile-agenda-copy">
                      <h2>
                        {weekdaysFull[ecWeekdayIndex(cursor)]}, {cursor.day}{' '}
                        {monthNames[cursor.month - 1]}
                      </h2>
                      <p>
                        {selectedDayItems.length > 0
                          ? t('daySchedule.totalEntries', { count: selectedDayItems.length })
                          : t('calendar.noSchedulesDay')}
                      </p>
                    </div>
                    {!readOnly && (
                      <Link
                        to={`/schedule/day/${ecPathParam(cursor)}`}
                        className="calendar-mobile-new-btn"
                      >
                        <span aria-hidden="true">+</span>
                        <span>{t('common.new')}</span>
                      </Link>
                    )}
                  </div>

                  {selectedDayItems.length > 0 && (
                    <div className="calendar-mobile-agenda-list">
                      {selectedDayItems.map((s) => {
                        const reporters = reporterNames(s)
                        const meta = [s.locationName, s.workContent || reporters]
                          .filter(Boolean)
                          .join(' · ')
                        const isReserve = s.isReserve
                        const tone = isReserve ? reserveTone : statusTone[s.status] ?? 'status-draft'
                        const itemBody = (
                          <>
                            <div className="calendar-mobile-agenda-time">
                              <span>
                                {ethiopianClock(
                                  new Date(s.startTime),
                                  timePeriodLabels,
                                )}
                              </span>
                              <span>
                                {ethiopianClock(
                                  new Date(s.endTime),
                                  timePeriodLabels,
                                )}
                              </span>
                            </div>
                            <span
                              className={`calendar-mobile-agenda-bar ${tone}`}
                              aria-hidden="true"
                            />
                            <div className="calendar-mobile-agenda-main">
                              <strong>{s.programTitle ?? `#${s.programId}`}</strong>
                              {meta && <span>{meta}</span>}
                            </div>
                            <span className={`calendar-mobile-agenda-status ${tone}`}>
                              {isReserve ? t('schedules.reserve') : (statusKey[s.status] ? t(statusKey[s.status]) : s.status)}
                            </span>
                          </>
                        )

                        if (readOnly) {
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setViewing(s)}
                              className="calendar-mobile-agenda-item"
                            >
                              {itemBody}
                            </button>
                          )
                        }

                        return (
                          <Link
                            key={s.id}
                            to={`/schedule/day/${ecPathParam(cursor)}`}
                            className="calendar-mobile-agenda-item"
                          >
                            {itemBody}
                          </Link>
                        )
                      })}
                    </div>
                  )}

                  {selectedDayReservations.length > 0 && (
                    <div className="calendar-mobile-agenda-list calendar-mobile-agenda-list--reserve">
                      {selectedDayReservations.map((r) => (
                        <div
                          key={`res-${r.id}`}
                          className="calendar-mobile-agenda-item calendar-mobile-agenda-item--reserve"
                        >
                          <span
                            className={`calendar-mobile-agenda-bar ${reserveTone}`}
                            aria-hidden="true"
                          />
                          <div className="calendar-mobile-agenda-main">
                            <strong>{t('cameramanReservations.standby')}</strong>
                            <span>{r.employeeName ?? `#${r.employeeId}`}</span>
                          </div>
                          <span
                            className={`calendar-mobile-agenda-status ${reserveTone}`}
                          >
                            {t('cameramanReservations.standby')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )
            })()}
          </div>

          <div className="surface-card calendar-month-scroll">
            <div className="calendar-weekdays">
              {weekdaysShort.map((d) => (
                <div
                  key={d}
                  className="calendar-weekday"
                >
                  {d}
                </div>
              ))}
            </div>
            <div className="calendar-month-grid">
              {monthCells.map((ec, i) => {
                const items = ec ? onDate(ec) : []
                const today = ec ? isToday(ec) : false
                const selected = ec ? sameDate(ec, cursor) : false
                const cellContent = ec ? (
                  <>
                    <div
                      className={`calendar-day-number ${today ? 'is-today' : ''} ${selected ? 'is-selected' : ''}`}
                    >
                      {ec.day}
                    </div>
                    <div className="calendar-events">
                      {items.slice(0, 4).map((s) => (
                        <Chip
                          key={s.id}
                          s={s}
                          compact
                          onClick={readOnly ? () => setViewing(s) : undefined}
                        />
                      ))}
                      {dayReservations(ec).map((r) => (
                        <ReserveChip key={`res-${r.id}`} r={r} compact />
                      ))}
                      {items.length > 4 && (
                        <div className="calendar-more-count">
                          +{items.length - 4} {t('calendar.more')}
                        </div>
                      )}
                    </div>
                  </>
                ) : null

                if (readOnly) {
                  return (
                    <div
                      key={ec ? ecLabelShort(ec) : `blank-${i}`}
                      onClick={() => ec && setCursor(ec)}
                      className={`calendar-day-cell is-readonly ${ec ? '' : 'is-empty'} ${selected ? 'is-selected' : ''}`}
                      aria-current={selected ? 'date' : undefined}
                    >
                      {cellContent}
                    </div>
                  )
                }

                return (
                  <Link
                    key={ec ? ecLabelShort(ec) : `blank-${i}`}
                    to={ec ? `/schedule/day/${ecPathParam(ec)}` : '#'}
                    className={`calendar-day-cell ${ec ? '' : 'is-empty'} ${selected ? 'is-selected' : ''}`}
                    aria-current={selected ? 'date' : undefined}
                  >
                    {cellContent}
                  </Link>
                )
              })}
            </div>
          </div>
        </>
      )}

      {/* Legend */}
      <div className={`status-legend ${view === 'month' ? 'is-hidden-mobile' : ''}`}>
        {Object.keys(statusKey).map((v) => (
          <span key={v} className="status-legend-item">
            <span className={`status-legend-dot ${statusTone[Number(v)]}`} />
            {t(statusKey[Number(v)])}
          </span>
        ))}
      </div>

      {viewing && (
        <ScheduleDetailsModal
          schedule={viewing}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}
