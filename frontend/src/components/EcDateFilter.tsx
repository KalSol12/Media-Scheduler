import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ecAddMonths,
  ecDaysInMonth,
  ecWeekdayIndex,
  ecLabel,
  ecLabelShort,
  ethiopianToday,
  type EcDate,
} from '../utils/ethiopian'

export default function EcDateFilter({
  value,
  onChange,
  placeholder,
  clearable = true,
}: {
  value: EcDate | null
  onChange: (d: EcDate | null) => void
  /** Trigger label shown when no date is selected. Defaults to the filter copy. */
  placeholder?: string
  /** Show the "All dates" (clear) action in the footer. Defaults to true. */
  clearable?: boolean
}) {
  const { t } = useTranslation()
  const monthNames = t('calendar.months', { returnObjects: true }) as string[]
  const weekdaysShort = t('calendar.weekdaysShort', {
    returnObjects: true,
  }) as string[]
  const [open, setOpen] = useState(false)
  const todayEc = useMemo(() => ethiopianToday(), [])
  const [pickerDate, setPickerDate] = useState<EcDate>(() => value ?? ethiopianToday())
  const [pickerMode, setPickerMode] = useState<'days' | 'months' | 'years'>('days')
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // Keep the mini calendar in sync with the active filter date.
  useEffect(() => {
    if (value) setPickerDate(value)
  }, [value])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (
        !wrapRef.current?.contains(event.target as Node) &&
        !panelRef.current?.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  // Mini-calendar grid (42 cells / 6 weeks max, Monday start)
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

  const stepPicker = (dir: -1 | 1) => {
    setPickerDate((d) => {
      if (pickerMode === 'years') return { ...d, year: d.year + dir * 12 }
      if (pickerMode === 'months') return { ...d, year: d.year + dir }
      return ecAddMonths(d, dir)
    })
  }

  return (
    <div ref={wrapRef} className="ec-date-dropdown">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`ec-date-dropdown-trigger ${value ? 'is-active' : ''} ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="ec-date-dropdown-icon"
        >
          <rect x="3" y="4" width="18" height="17" rx="3" />
          <path d="M8 2v4M16 2v4M3 10h18" />
        </svg>
        <span className="ec-date-dropdown-label">
          {value
            ? ecLabel(value, monthNames)
            : placeholder ?? t('schedules.filterByDate')}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
          className={`ec-date-dropdown-chevron ${open ? 'is-open' : ''}`}
        >
          <path
            d="M6 8l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          ref={panelRef}
          className="ec-date-dropdown-menu ec-date-dropdown-menu--cal"
          role="dialog"
          aria-label={t('schedules.filterByDate')}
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
                  const selected = Boolean(value && sameDate(ec, value))
                  const today = sameDate(ec, todayEc)
                  return (
                    <button
                      key={`${ec.year}-${ec.month}-${ec.day}`}
                      type="button"
                      className={[
                        'mini-cal-day-btn',
                        outside ? 'is-outside' : '',
                        today ? 'is-today' : '',
                        selected ? 'is-selected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => {
                        onChange(ec)
                        setOpen(false)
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
                  Boolean(value) &&
                  pickerDate.year === (value as EcDate).year &&
                  monthNum === (value as EcDate).month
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
                const isSelected = Boolean(value) && y === (value as EcDate).year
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

          <div className="ec-date-dropdown-footer">
            {clearable && value && (
              <button
                type="button"
                className="mini-cal-footer-btn"
                onClick={() => {
                  onChange(null)
                  setOpen(false)
                }}
              >
                {t('schedules.allDates')}
              </button>
            )}
            <button
              type="button"
              className="mini-cal-footer-btn is-primary"
              onClick={() => {
                onChange(ethiopianToday())
                setOpen(false)
              }}
            >
              {t('common.today')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
