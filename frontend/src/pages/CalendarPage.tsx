import { useTranslation } from 'react-i18next'
import ScheduleCalendar from '../components/ScheduleCalendar'

export default function CalendarPage() {
  const { t } = useTranslation()
  return (
    <ScheduleCalendar
      title={t('pages.calendar')}
      description={t('pages.calendarDescription')}
      readOnly
    />
  )
}
