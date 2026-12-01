import { useTranslation } from 'react-i18next'
import type { Employee } from '../api/types'
import {
  ecDaysInMonth,
  ecMonthNames,
  toEthiopic,
  type EcDate,
  type EcTime,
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
}: {
  employees: Employee[]
  selected: string[]
  onChange: (ids: string[]) => void
  emptyText: string
}) {
  const toggle = (id: string) =>
    onChange(
      selected.includes(id)
        ? selected.filter((x) => x !== id)
        : [...selected, id],
    )

  return (
    <div className="border border-slate-300 rounded-lg max-h-44 overflow-y-auto bg-white">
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

export function EcDatePicker({
  value,
  onChange,
}: {
  value: EcDate
  onChange: (d: EcDate) => void
}) {
  const { t } = useTranslation()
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
        {ecMonthNames.map((name, i) => (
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

export function EcTimePicker({
  value,
  onChange,
}: {
  value: EcTime
  onChange: (t: EcTime) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-3 gap-2">
      <select
        required
        value={value.hour}
        onChange={(e) => onChange({ ...value, hour: Number(e.target.value) })}
        className={selectCls}
        aria-label={t('schedules.hour')}
      >
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <select
        required
        value={value.minute}
        onChange={(e) =>
          onChange({ ...value, minute: Number(e.target.value) })
        }
        className={selectCls}
        aria-label={t('schedules.minute')}
      >
        {Array.from({ length: 12 }, (_, i) => i * 5).map((m) => (
          <option key={m} value={m}>
            {String(m).padStart(2, '0')}
          </option>
        ))}
      </select>
      <select
        required
        value={value.period}
        onChange={(e) =>
          onChange({ ...value, period: e.target.value as 'AM' | 'PM' })
        }
        className={selectCls}
        aria-label={t('schedules.period')}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  )
}
