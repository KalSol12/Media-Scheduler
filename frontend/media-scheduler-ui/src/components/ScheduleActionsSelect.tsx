import { useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'

type ScheduleAction = () => void | Promise<void>

interface ScheduleActionsSelectProps {
  onView: ScheduleAction
  onEdit?: ScheduleAction
  onSubmit?: ScheduleAction
  onWithdraw?: ScheduleAction
  onDelete?: ScheduleAction
}

export default function ScheduleActionsSelect({
  onView,
  onEdit,
  onSubmit,
  onWithdraw,
  onDelete,
}: ScheduleActionsSelectProps) {
  const { t } = useTranslation()
  const [selectedAction, setSelectedAction] = useState('')

  const actions: { value: string; label: string; run: ScheduleAction }[] = [
    { value: 'view', label: t('schedules.viewDetails'), run: onView },
    ...(onEdit ? [{ value: 'edit', label: t('common.edit'), run: onEdit }] : []),
    ...(onSubmit ? [{ value: 'submit', label: t('schedules.submit'), run: onSubmit }] : []),
    ...(onWithdraw ? [{ value: 'withdraw', label: t('schedules.withdraw'), run: onWithdraw }] : []),
    ...(onDelete ? [{ value: 'delete', label: t('common.delete'), run: onDelete }] : []),
  ]

  const handleChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const action = actions.find((item) => item.value === event.target.value)
    setSelectedAction('')
    if (action) void action.run()
  }

  return (
    <select
      className="row-actions-select"
      value={selectedAction}
      onChange={handleChange}
      aria-label={t('common.actions')}
    >
      <option value="">{t('common.actions')}</option>
      {actions.map((action) => (
        <option key={action.value} value={action.value}>
          {action.label}
        </option>
      ))}
    </select>
  )
}
