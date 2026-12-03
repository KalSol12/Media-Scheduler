import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  getEmployees,
  getLocations,
  getPrograms,
  getSchedules,
} from '../api/client'
import {
  PersonnelRole,
  ScheduleStatus,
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
  ecMonthNames,
  ecPathParam,
  ecWeekStart,
  ecWeekdayIndex,
  ethiopianClock,
  ethiopianDate,
  ethiopianRange,
  fromEthiopic,
  sameEcDay,
  toEthiopic,
  type EcDate,
} from '../utils/ethiopian'

type View = 'day' | 'week' | 'month'

const statusTone: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status-draft',
  [ScheduleStatus.Pending]: 'status-pending',
  [ScheduleStatus.Approved]: 'status-approved',
  [ScheduleStatus.Rejected]: 'status-rejected',
  [ScheduleStatus.Withdrawn]: 'status-withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status-changes',
}

const statusBadgeTone: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status-pill--draft',
  [ScheduleStatus.Pending]: 'status-pill--pending',
  [ScheduleStatus.Approved]: 'status-pill--approved',
  [ScheduleStatus.Rejected]: 'status-pill--rejected',
  [ScheduleStatus.Withdrawn]: 'status-pill--withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status-pill--changes',
}

const statusKey: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status.draft',
  [ScheduleStatus.Pending]: 'status.pending',
  [ScheduleStatus.Approved]: 'status.approved',
  [ScheduleStatus.Rejected]: 'status.rejected',
  [ScheduleStatus.Withdrawn]: 'status.withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status.changesRequested',
}

// Gregorian "YYYY-MM-DD" for the print-report query param
const toDateInput = (ec: EcDate) => {
  const d = fromEthiopic(ec)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function Chip({ s, compact }: { s: DailyScheduleEntryDto; compact?: boolean }) {
  const { t } = useTranslation()
  const reporters = reporterNames(s)
  const cameramen = cameramanNames(s)
  const clock = ethiopianClock(new Date(s.startTime))
  return (
    <div
      className={`calendar-event ${statusTone[s.status] ?? 'status-draft'}`}
      title={`${s.programTitle ?? ''} ${ethiopianRange(s.startTime, s.endTime)} | ${statusKey[s.status] ? t(statusKey[s.status]) : s.status} | R: ${reporters || '—'} C: ${cameramen || '—'}`}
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

export default function ScheduleCalendar({
  title,
  showContentFilters = true,
}: {
  title: string
  description?: string
  showContentFilters?: boolean
}) {
  const { t } = useTranslation()
  const [view, setView] = useState<View>('month')
  const [cursor, setCursor] = useState<EcDate>(() => toEthiopic(new Date()))
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerDate, setPickerDate] = useState<EcDate>(() => cursor)
  const [pickerMode, setPickerMode] = useState<'days' | 'months' | 'years'>('days')
  const pickerRef = useRef<HTMLDivElement>(null)
  const [schedules, setSchedules] = useState<DailyScheduleEntryDto[]>([])
  const [programs, setPrograms] = useState<MediaProgram[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [fProgram, setFProgram] = useState('')
  const [fLocation, setFLocation] = useState('')
  const [fReporter, setFReporter] = useState('')
  const [fCameraman, setFCameraman] = useState('')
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
    setPickerMode('days')
    setPickerOpen((open) => !open)
  }

  const personnelName = (s: DailyScheduleEntryDto, role: number) =>
    s.personnel.find((p) => p.role === role)?.employeeName ?? ''

  const filtered = useMemo(
    () =>
      schedules.filter((s) => {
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
        return true
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schedules, fProgram, fLocation, fStatus, fReporter, fCameraman, employees],
  )

  const onDate = (ec: EcDate) =>
    filtered
      .filter((s) => sameEcDay(s.startTime, ec))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))

  const navigate = (dir: 1 | -1) => {
    setCursor((c) => {
      if (view === 'day') return ecAddDays(c, dir)
      if (view === 'week') return ecAddDays(c, dir * 7)
      return ecAddMonths(c, dir)
    })
  }

  const todayEc = toEthiopic(new Date())
  const isToday = (ec: EcDate) =>
    ec.year === todayEc.year &&
    ec.month === todayEc.month &&
    ec.day === todayEc.day

  const weekdaysShort = t('calendar.weekdaysShort', {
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

  const periodPrimary =
    view === 'day'
      ? `${weekdaysShort[ecWeekdayIndex(cursor)]}, ${cursor.day} ${ecMonthNames[cursor.month - 1]}`
      : view === 'week'
        ? weekStart.month === weekEnd.month
          ? `${ecMonthNames[weekStart.month - 1]} ${weekStart.day} – ${weekEnd.day}`
          : `${ecMonthNames[weekStart.month - 1].slice(0, 3)} ${weekStart.day} – ${ecMonthNames[weekEnd.month - 1].slice(0, 3)} ${weekEnd.day}`
        : ecMonthNames[cursor.month - 1]

  const periodYear = view === 'week' ? weekEnd.year : cursor.year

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

  const selectCls =
    'border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white'

  return (
    <div className="calendar-page">
      <header className="calendar-header surface-card" aria-label={title}>
        <div className="calendar-header-left">
          <div className="calendar-picker-wrap" ref={pickerRef}>
            <button
              type="button"
              className="calendar-period-trigger"
              onClick={openPicker}
              aria-expanded={pickerOpen}
              aria-haspopup="dialog"
              title={`${ecMonthNames[cursor.month - 1]} ${cursor.year}`}
            >
              <span className="calendar-period-month">{periodPrimary}</span>
              <span className="calendar-period-year">{periodYear}</span>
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
                        {ecMonthNames[pickerDate.month - 1]}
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
                    {ecMonthNames.map((name, i) => {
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
                      {ecMonthNames[pickerDate.month - 1]} {pickerDate.year}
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

          <div className="calendar-nav-arrows">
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
          </div>

          <button
            type="button"
            className="calendar-today-btn"
            onClick={() => setCursor(toEthiopic(new Date()))}
            title={ecLabelShort(todayEc)}
          >
            {t('common.today')}
          </button>
        </div>

        <div className="calendar-header-right">
          {view === 'day' && (
            <Link
              to={`/print/schedule?date=${toDateInput(cursor)}`}
              target="_blank"
              className="app-button app-button--secondary"
            >
              {t('calendar.printReport')}
            </Link>
          )}
          <div className="calendar-view-toggle" role="group" aria-label={title}>
            {(['day', 'week', 'month'] as View[]).map((v) => (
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
        </div>
      </header>

      {showContentFilters && (
      <div className="calendar-filters surface-card">
        <select
          value={fProgram}
          aria-label={t('calendar.filterProgram')}
          onChange={(e) => setFProgram(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allPrograms')}</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
        <select
          value={fLocation}
          aria-label={t('calendar.filterLocation')}
          onChange={(e) => setFLocation(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allLocations')}</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.locationName}
            </option>
          ))}
        </select>
        <select
          value={fReporter}
          aria-label={t('calendar.filterReporter')}
          onChange={(e) => setFReporter(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allReporters')}</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName}
            </option>
          ))}
        </select>
        <select
          value={fCameraman}
          aria-label={t('calendar.filterCameraman')}
          onChange={(e) => setFCameraman(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allCameramen')}</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName}
            </option>
          ))}
        </select>
        <select
          value={fStatus}
          aria-label={t('calendar.filterStatus')}
          onChange={(e) => setFStatus(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allStatuses')}</option>
          {Object.keys(statusKey).map((v) => (
            <option key={v} value={v}>
              {t(statusKey[Number(v)])}
            </option>
          ))}
        </select>
      </div>
      )}

      {error && <div role="alert" className="app-alert app-alert--error">{error}</div>}

      {loading ? (
        <div className="calendar-loading">{t('common.loading')}</div>
      ) : view === 'day' ? (
        <DayView schedules={onDate(cursor)} />
      ) : view === 'week' ? (
        <div className="calendar-week-scroll">
          <div className="calendar-week-grid">
          {weekDays.map((d) => {
            const today = isToday(d)
            const selected = sameDate(d, cursor)
            return (
            <Link
              key={ecLabelShort(d)}
              to={`/schedule/day/${ecPathParam(d)}`}
              className={`calendar-week-card ${selected ? 'is-selected' : ''}`}
            >
              <div className={`calendar-week-card-title ${today ? 'is-today' : ''} ${selected ? 'is-selected' : ''}`}>
                {weekdaysShort[ecWeekdayIndex(d)]} {d.day}{' '}
                {ecMonthNames[d.month - 1]}
                {d.year !== cursor.year ? ` ${d.year}` : ''}
              </div>
              <div className="space-y-1">
                {onDate(d).map((s) => (
                  <Chip key={s.id} s={s} compact />
                ))}
              </div>
            </Link>
            )
          })}
          </div>
        </div>
      ) : (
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
              return (
                <Link
                  key={ec ? ecLabelShort(ec) : `blank-${i}`}
                  to={ec ? `/schedule/day/${ecPathParam(ec)}` : '#'}
                  className={`calendar-day-cell ${ec ? '' : 'is-empty'} ${selected ? 'is-selected' : ''}`}
                  aria-current={selected ? 'date' : undefined}
                >
                  {ec && (
                    <>
                      <div
                        className={`calendar-day-number ${today ? 'is-today' : ''} ${selected ? 'is-selected' : ''}`}
                      >
                        {ec.day}
                      </div>
                      <div className="calendar-events">
                        {items.slice(0, 4).map((s) => (
                          <Chip key={s.id} s={s} compact />
                        ))}
                        {items.length > 4 && (
                          <div className="calendar-more-count">
                            +{items.length - 4} {t('calendar.more')}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="status-legend">
        {Object.keys(statusKey).map((v) => (
          <span key={v} className="status-legend-item">
            <span className={`status-legend-dot ${statusTone[Number(v)]}`} />
            {t(statusKey[Number(v)])}
          </span>
        ))}
      </div>
    </div>
  )
}

function DayView({ schedules }: { schedules: DailyScheduleEntryDto[] }) {
  const { t } = useTranslation()
  const headers = [
    '#',
    t('schedules.program'),
    t('schedules.workContent'),
    t('schedules.location'),
    t('schedules.time'),
    t('schedules.reporter'),
    t('schedules.cameraman'),
    t('schedules.status'),
  ]
  return (
    <div className="surface-card calendar-day-table">
      <table className="data-table">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            {headers.map(
              (h) => (
                <th
                  key={h}
                  className="text-left px-3 py-2 font-medium text-slate-600"
                >
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {schedules.length === 0 ? (
            <tr>
              <td colSpan={8}>
                <div className="table-empty-state" role="status">
                  <span className="table-empty-mark" aria-hidden="true">MS</span>
                  <span>{t('calendar.noSchedulesDay')}</span>
                </div>
              </td>
            </tr>
          ) : (
            schedules.map((s, idx) => {
              const reporters = reporterNames(s)
              const cameramen = cameramanNames(s)
              return (
                <tr key={s.id} className="border-b border-gray-100">
                  <td className="px-3 py-2 text-slate-800">{idx + 1}</td>
                  <td className="px-3 py-2 text-slate-800">
                    {s.programTitle ?? `#${s.programId}`}
                  </td>
                  <td className="px-3 py-2 text-slate-800">{s.workContent ?? '—'}</td>
                  <td className="px-3 py-2 text-slate-800">
                    {s.locationName ?? `#${s.locationId}`}
                  </td>
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                    <div className="text-xs text-slate-500">
                      {ethiopianDate(new Date(s.startTime))}
                    </div>
                    {ethiopianRange(s.startTime, s.endTime)}
                  </td>
                  <td className="px-3 py-2 text-slate-800">{reporters || '—'}</td>
                  <td className="px-3 py-2 text-slate-800">{cameramen || '—'}</td>
                  <td className="px-3 py-2">
                    <span className={`status-pill ${statusBadgeTone[s.status] ?? 'status-pill--draft'}`}>
                      {statusKey[s.status] ? t(statusKey[s.status]) : s.status}
                    </span>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
