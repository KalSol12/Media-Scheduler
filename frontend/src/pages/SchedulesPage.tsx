import { useTranslation } from 'react-i18next'
import ScheduleCalendar from '../components/ScheduleCalendar'

export default function SchedulesPage() {
  const { t } = useTranslation()
  return (
    <ScheduleCalendar
      title={t('pages.schedules')}
      description={t('pages.schedulesDescription')}
      showContentFilters={false}
    />
  )
}
