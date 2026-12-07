import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { Employee } from '../api/types'
import {
  ecDaysInMonth,
  toEthiopic,
  type EcDate,
  type EcTime,
  type EcTimePeriod,
  type EcTimePeriodLabels,
} from '../utils/ethiopian'

export const selectCls =
  'w-full border border-slate-300 rounded-lg px-2.5 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow bg-white'

const EC_YEAR_MIN_OFFSET = -2
const EC_YEAR_MAX_OFFSET = 10

export function PersonnelPicker({
  employees,
  selected,
  onChange,
  emptyText,
  disabled = false,
  maxHeight,
}: {
  employees: Employee[]
  selected: string[]
  onChange: (ids: string[]) => void
  emptyText: string
  disabled?: boolean
  maxHeight?: number
}) {
  const toggle = (id: string) =>
    onChange(
      selected.includes(id)
        ? selected.filter((x) => x !== id)
        : [...selected, id],
    )

  return (
    <div
      className="border border-slate-300 rounded-lg overflow-y-auto bg-white"
      style={{ maxHeight: maxHeight ?? 176 }}
    >
      {employees.length === 0 && (
        <p className="text-sm text-slate-400 px-3 py-2">{emptyText}</p>
      )}
      {employees.map((emp) => {
        const id = String(emp.id)
        return (
          <label
            key={emp.id}
            className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-slate-50 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={selected.includes(id)}
              disabled={disabled}
              onChange={() => toggle(id)}
            />
            <span>
              {emp.fullName}{' '}
              <span className="text-slate-400">({emp.employeeCode})</span>
            </span>
          </label>
        )
      })}
    </div>
  )
}

export function MultiSelectDropdown({
  employees,
  selected,
  onChange,
  placeholder,
  emptyText,
  disabled,
  clearLabel,
}: {
  employees: Employee[]
  selected: string[]
  onChange: (ids: string[]) => void
  placeholder: string
  emptyText: string
  disabled?: boolean
  clearLabel: string
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{
    top: number
    left: number
    width: number
    maxHeight: number
  } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const r = btnRef.current?.getBoundingClientRect()
      if (r) {
        const width = Math.min(Math.max(r.width, 220), window.innerWidth - 24)
        const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12))
        const spaceBelow = Math.max(0, window.innerHeight - r.bottom - 16)
        const spaceAbove = Math.max(0, r.top - 16)
        const desiredHeight = Math.min(
          220,
          Math.max(
            72,
            employees.length * 32 + (selected.length > 0 ? 54 : 12),
          ),
        )
        const openBelow =
          spaceBelow >= Math.min(desiredHeight, 160)
          || spaceBelow >= spaceAbove
        const maxHeight = Math.min(
          desiredHeight,
          openBelow ? spaceBelow : spaceAbove,
        )
        const top = openBelow
          ? r.bottom + 4
          : Math.max(8, r.top - maxHeight - 4)
        setPos({ top, left, width, maxHeight })
      }
    }
    updatePosition()
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        !wrapRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [employees.length, open, selected.length])

  const label =
    selected.length === 0
      ? placeholder
      : t('approvals.selectedCount', { count: selected.length })

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={`${selectCls} flex items-center justify-between gap-2 text-left ${
          selected.length === 0 ? 'text-slate-400' : 'text-slate-800'
        }`}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span className="truncate">{label}</span>
        <span aria-hidden="true" className="text-slate-400">▾</span>
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            className="approval-multiselect-menu fixed rounded-lg border border-slate-200 bg-white shadow-lg"
            style={
              {
                top: pos.top,
                left: pos.left,
                width: pos.width,
                maxHeight: pos.maxHeight,
              }
            }
          >
            {selected.length > 0 && (
              <button
                type="button"
                className="approval-multiselect-clear"
                disabled={disabled}
                onClick={() => onChange([])}
              >
                {clearLabel}
              </button>
            )}
            <PersonnelPicker
              employees={employees}
              selected={selected}
              onChange={onChange}
              emptyText={emptyText}
              disabled={disabled}
              maxHeight={Math.max(72, pos.maxHeight - (selected.length > 0 ? 42 : 8))}
            />
          </div>,
          document.body,
        )}
    </div>
  )
}

export interface FilterOption {
  value: string
  label: string
}

export function StatusFilterIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="10" cy="10" r="1.7" fill="currentColor" />
    </svg>
  )
}

export function ApprovalsFilterIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="6" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="m7.1 10.2 1.9 1.9 3.9-4.3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function AuditFilterIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M5 5.5h10M5 10h10M5 14.5h6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function FilterDropdown({
  label,
  icon,
  value,
  options,
  allLabel,
  onChange,
  showPrefix = true,
}: {
  label: string
  icon?: ReactNode
  value: string
  options: FilterOption[]
  allLabel?: string
  onChange: (value: string) => void
  showPrefix?: boolean
}) {
  const { t } = useTranslation()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [pos, setPos] = useState<{
    top?: number
    bottom?: number
    left: number
    width: number
    maxHeight: number
  } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const allItems = useMemo(
    () =>
      allLabel === undefined
        ? options
        : [{ value: '', label: allLabel }, ...options],
    [allLabel, options],
  )
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase()
    if (!q) return allItems
    return allItems.filter((o) => o.label.toLocaleLowerCase().includes(q))
  }, [allItems, query])

  const selected = allItems.find((o) => o.value === value) ?? allItems[0]
  const selectedLabel = selected?.label ?? label
  const searchable = options.length > 6

  useEffect(() => {
    if (!open) return
    const update = () => {
      const r = btnRef.current?.getBoundingClientRect()
      if (!r) return
      const width = Math.min(Math.max(r.width, 248), window.innerWidth - 24)
      const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12))
      const spaceBelow = window.innerHeight - r.bottom - 12
      const spaceAbove = r.top - 12
      const openUp = spaceBelow < 240 && spaceAbove > spaceBelow
      const maxHeight = Math.max(
        160,
        Math.min(332, openUp ? spaceAbove : spaceBelow),
      )
      setPos({
        ...(openUp
          ? { bottom: window.innerHeight - r.top + 6 }
          : { top: r.bottom + 6 }),
        left,
        width,
        maxHeight,
      })
    }
    update()

    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onScroll = (e: Event) => {
      // Keep the menu open while its own option list scrolls.
      if (wrapRef.current?.contains(e.target as Node)) return
      setOpen(false)
    }
    const onResize = () => setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => {
      if (searchable) searchRef.current?.focus()
      else listRef.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [open, searchable])

  const currentIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1)

  useEffect(() => {
    if (!open) return
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${currentIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [currentIndex, open])

  const openMenu = () => {
    const index = allItems.findIndex((o) => o.value === value)
    setQuery('')
    setActiveIndex(index >= 0 ? index : 0)
    setOpen(true)
  }

  const closeMenu = () => setOpen(false)

  const choose = (next: string) => {
    onChange(next)
    closeMenu()
    btnRef.current?.focus()
  }

  const move = (delta: 1 | -1) => {
    if (filtered.length === 0) return
    setActiveIndex((currentIndex + delta + filtered.length) % filtered.length)
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        openMenu()
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      move(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      move(-1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActiveIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActiveIndex(Math.max(filtered.length - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (filtered[currentIndex]) choose(filtered[currentIndex].value)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      closeMenu()
      btnRef.current?.focus()
    } else if (e.key === 'Tab') {
      closeMenu()
    }
  }

  return (
    <div ref={wrapRef} className="filter-dropdown" onKeyDown={onKeyDown}>
      <button
        ref={btnRef}
        type="button"
        className={`filter-dropdown-trigger ${open ? 'is-open' : ''} ${value ? 'is-active' : ''}`}
        onClick={() => (open ? closeMenu() : openMenu())}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selectedLabel}`}
        title={`${label}: ${selectedLabel}`}
      >
        {icon && (
          <span className="filter-dropdown-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <span
          className={`filter-dropdown-label ${value ? '' : 'is-placeholder'}`}
        >
          {value && showPrefix && (
            <>
              <span className="filter-dropdown-prefix">{label}</span>
              <span aria-hidden="true"> · </span>
            </>
          )}
          {selectedLabel}
        </span>
        <svg
          className="filter-dropdown-chevron"
          width="14"
          height="14"
          viewBox="0 0 20 20"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M5 7.5l5 5 5-5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && pos && (
        <div
          className="filter-dropdown-menu"
          style={{
            top: pos.top,
            bottom: pos.bottom,
            left: pos.left,
            width: pos.width,
            maxHeight: pos.maxHeight,
          }}
        >
          {searchable && (
            <label className="filter-dropdown-search">
              <svg
                width="14"
                height="14"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="9" cy="9" r="5.4" stroke="currentColor" strokeWidth="1.7" />
                <path d="m13.2 13.2 3.3 3.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIndex(0)
                }}
                placeholder={t('common.search')}
                aria-label={t('common.search')}
                role="combobox"
                aria-expanded="true"
                aria-haspopup="listbox"
                aria-controls={listId}
                aria-activedescendant={
                  filtered[currentIndex]
                    ? `${listId}-${currentIndex}`
                    : undefined
                }
                aria-autocomplete="list"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          )}

          <div
            id={listId}
            ref={listRef}
            className="filter-dropdown-options"
            role="listbox"
            aria-label={label}
            tabIndex={-1}
            aria-activedescendant={
              filtered[currentIndex] ? `${listId}-${currentIndex}` : undefined
            }
          >
            {filtered.length === 0 ? (
              <p className="filter-dropdown-empty">{t('calendar.noMatches')}</p>
            ) : (
              filtered.map((option, index) => {
                const isSelected = option.value === value
                return (
                  <button
                    key={option.value || `${listId}-all`}
                    id={`${listId}-${index}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-index={index}
                    className={`filter-dropdown-option ${isSelected ? 'is-selected' : ''} ${index === currentIndex ? 'is-highlighted' : ''}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(option.value)}
                  >
                    <span className="filter-dropdown-option-label">
                      {option.label}
                    </span>
                    {isSelected && (
                      <svg
                        className="filter-dropdown-check"
                        width="14"
                        height="14"
                        viewBox="0 0 20 20"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="m4.5 10.5 3.5 3.5 7.5-8"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function EcDatePicker({
  value,
  onChange,
}: {
  value: EcDate
  onChange: (d: EcDate) => void
}) {
  const { t } = useTranslation()
  const monthNames = t('calendar.months', { returnObjects: true }) as string[]
  const todayEc = toEthiopic(new Date())
  const years = Array.from(
    { length: EC_YEAR_MAX_OFFSET - EC_YEAR_MIN_OFFSET + 1 },
    (_, i) => todayEc.year + EC_YEAR_MIN_OFFSET + i,
  )
  const daysInMonth = ecDaysInMonth(value.year, value.month)
  const day = Math.min(value.day, daysInMonth)

  return (
    <div className="grid grid-cols-3 gap-2">
      <select
        required
        value={value.year}
        onChange={(e) =>
          onChange({
            ...value,
            year: Number(e.target.value),
            day: Math.min(value.day, ecDaysInMonth(Number(e.target.value), value.month)),
          })
        }
        className={selectCls}
        aria-label={t('schedules.ecYear')}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <select
        required
        value={value.month}
        onChange={(e) => {
          const month = Number(e.target.value)
          onChange({
            ...value,
            month,
            day: Math.min(value.day, ecDaysInMonth(value.year, month)),
          })
        }}
        className={selectCls}
        aria-label={t('schedules.ecMonth')}
      >
        {monthNames.map((name, i) => (
          <option key={name} value={i + 1}>
            {name}
          </option>
        ))}
      </select>
      <select
        required
        value={day}
        onChange={(e) => onChange({ ...value, day: Number(e.target.value) })}
        className={selectCls}
        aria-label={t('schedules.ecDay')}
      >
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
    </div>
  )
}

function TimeWheelColumn({
  label,
  options,
  selected,
  onChange,
  loop = true,
}: {
  label: string
  options: string[]
  selected: string
  onChange: (value: string) => void
  loop?: boolean
}) {
  const wheelRef = useRef<HTMLDivElement>(null)
  const rowHeight = 40
  const selectedIndex = Math.max(0, options.indexOf(selected))
  const repeatedOptions = Array.from({ length: loop ? 5 : 1 }, (_, cycle) =>
    options.map((option, index) => ({ option, index, cycle })),
  ).flat()

  useEffect(() => {
    if (wheelRef.current) {
      wheelRef.current.scrollTop = ((loop ? 2 * options.length : 0) + selectedIndex) * rowHeight
    }
  }, [])

  return (
    <div className="ec-time-column">
      <span className="ec-time-column-label">{label}</span>
      <div
        ref={wheelRef}
        className="ec-time-wheel"
        role="listbox"
        aria-label={label}
        onScroll={(event) => {
          const wheel = event.currentTarget
          let virtualIndex = Math.round(wheel.scrollTop / rowHeight)
          let index: number
          if (loop) {
            const cycle = Math.floor(virtualIndex / options.length)
            index = ((virtualIndex % options.length) + options.length) % options.length
            if (cycle < 1) {
              virtualIndex += options.length * 2
              wheel.scrollTop = virtualIndex * rowHeight
            } else if (cycle >= 4) {
              virtualIndex -= options.length * 2
              wheel.scrollTop = virtualIndex * rowHeight
            }
          } else {
            index = Math.max(0, Math.min(options.length - 1, virtualIndex))
          }
          if (options[index] !== selected) onChange(options[index])
        }}
      >
        {repeatedOptions.map(({ option, index, cycle }) => (
          <button
            key={`${cycle}-${option}`}
            type="button"
            role="option"
            aria-selected={option === selected}
            className={`ec-time-wheel-option ${option === selected ? 'is-selected' : ''}`}
            onClick={() => {
              onChange(option)
              const cycleOffset = loop ? options.length * 2 : 0
              wheelRef.current?.scrollTo({ top: (cycleOffset + index) * rowHeight, behavior: 'smooth' })
            }}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  )
}

const ecHoursForPeriod = (period: EcTimePeriod) =>
  period === 'morning' || period === 'evening'
    ? [12, 1, 2, 3, 4, 5]
    : [6, 7, 8, 9, 10, 11]

export function EcTimePicker({
  value,
  onChange,
}: {
  value: EcTime
  onChange: (t: EcTime) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const pickerRef = useRef<HTMLDivElement>(null)
  const periods: EcTimePeriod[] = ['morning', 'afternoon', 'evening', 'night']
  const periodLabels: EcTimePeriodLabels = {
    morning: t('timePeriods.morning'),
    afternoon: t('timePeriods.afternoon'),
    evening: t('timePeriods.evening'),
    night: t('timePeriods.night'),
  }
  const hourOptions = ecHoursForPeriod(draft.period)
  const periodOptions = periods.map((period) => ({
    period,
    label: periodLabels[period],
  }))

  useEffect(() => {
    if (!open) setDraft(value)
  }, [value, open])

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <div className="ec-time-picker-wrap" ref={pickerRef}>
      <button
        type="button"
        className="ec-time-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setDraft(value)
          setOpen((current) => !current)
        }}
      >
        <span>{`${String(value.hour).padStart(2, '0')} : ${String(value.minute).padStart(2, '0')} ${periodLabels[value.period]}`}</span>
        <svg className="ec-time-trigger-chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="m5.5 7.5 4.5 4.5 4.5-4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="ec-time-popover" role="dialog" aria-label={t('schedules.period')}>
          <div className="ec-time-popover-fields">
            <TimeWheelColumn
              key={draft.period}
              label={t('schedules.hour')}
              options={hourOptions.map((hour) => String(hour).padStart(2, '0'))}
              selected={String(draft.hour).padStart(2, '0')}
              onChange={(hour) => setDraft((current) => ({ ...current, hour: Number(hour) }))}
            />
            <TimeWheelColumn
              label={t('schedules.minute')}
              options={Array.from({ length: 60 }, (_, index) => String(index).padStart(2, '0'))}
              selected={String(draft.minute).padStart(2, '0')}
              onChange={(minute) => setDraft((current) => ({ ...current, minute: Number(minute) }))}
            />
            <TimeWheelColumn
              label={t('schedules.period')}
              options={periodOptions.map(({ label }) => label)}
              selected={periodLabels[draft.period]}
              loop={false}
              onChange={(label) => {
                const nextPeriod = periodOptions.find((option) => option.label === label)?.period
                if (!nextPeriod) return
                setDraft((current) => {
                  const nextHourOptions = ecHoursForPeriod(nextPeriod)
                  return {
                    ...current,
                    period: nextPeriod,
                    hour: nextHourOptions.includes(current.hour)
                      ? current.hour
                      : nextPeriod === 'morning' || nextPeriod === 'evening'
                        ? 12
                        : 6,
                  }
                })
              }}
            />
          </div>
          <div className="ec-time-popover-actions">
            <button type="button" className="app-button app-button--secondary" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
            <button type="button" className="app-button app-button--primary" onClick={() => { onChange(draft); setOpen(false) }}>{t('common.save')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
