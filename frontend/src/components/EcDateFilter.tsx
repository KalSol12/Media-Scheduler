import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EcDatePicker } from './schedulePickers'
import { ecLabel, toEthiopic, type EcDate } from '../utils/ethiopian'

export default function EcDateFilter({
  value,
  onChange,
}: {
  value: EcDate | null
  onChange: (d: EcDate | null) => void
}) {
  const { t } = useTranslation()
  const monthNames = t('calendar.months', { returnObjects: true }) as string[]
  const [open, setOpen] = useState(false)
  const [fallbackDate] = useState(() => toEthiopic(new Date()))
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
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

  const pickerValue = value ?? fallbackDate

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
          {value ? ecLabel(value, monthNames) : t('schedules.filterByDate')}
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
          className="ec-date-dropdown-menu"
          role="dialog"
          aria-label={t('schedules.filterByDate')}
        >
          <div className="ec-date-dropdown-header">
            <span>{t('schedules.ethiopianDate')}</span>
            {value && (
              <button
                type="button"
                className="ec-date-dropdown-clear"
                onClick={() => {
                  onChange(null)
                  setOpen(false)
                }}
              >
                {t('schedules.allDates')}
              </button>
            )}
          </div>
          <EcDatePicker value={pickerValue} onChange={onChange} />
          <div className="ec-date-dropdown-footer">
            <button
              type="button"
              className="mini-cal-footer-btn is-primary"
              onClick={() => {
                onChange(toEthiopic(new Date()))
                setOpen(false)
              }}
            >
              {t('common.today')}
            </button>
            <button
              type="button"
              className="mini-cal-footer-btn"
              onClick={() => setOpen(false)}
            >
              {t('common.close')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
