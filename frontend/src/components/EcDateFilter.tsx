import { useTranslation } from 'react-i18next'
import { EcDatePicker } from './schedulePickers'
import { toEthiopic, type EcDate } from '../utils/ethiopian'

export default function EcDateFilter({
  value,
  onChange,
}: {
  value: EcDate | null
  onChange: (d: EcDate | null) => void
}) {
  const { t } = useTranslation()

  if (value === null) {
    return (
      <button
        type="button"
        onClick={() => onChange(toEthiopic(new Date()))}
        className="filter-chip"
        aria-pressed={false}
      >
        {t('schedules.filterByDate')}
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <div className="w-64">
        <EcDatePicker value={value} onChange={onChange} />
      </div>
      <button
        type="button"
        onClick={() => onChange(null)}
        className="filter-chip"
        aria-pressed={true}
      >
        {t('schedules.allDates')}
      </button>
    </div>
  )
}
