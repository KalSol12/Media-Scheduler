import { useTranslation } from 'react-i18next'
import { PersonnelRole, type DailyScheduleEntryDto } from '../api/types'
import Modal from './Modal'
import { statusLabel } from './statusLabels'
import {
  ethiopianDateLong,
  ethiopianRange,
  localWeekdayIndex,
  type EcTimePeriodLabels,
} from '../utils/ethiopian'

export default function ScheduleDetailsModal({
  schedule,
  onClose,
}: {
  schedule: DailyScheduleEntryDto
  onClose: () => void
}) {
  const { t } = useTranslation()
  const timePeriodLabels: EcTimePeriodLabels = {
    morning: t('timePeriods.morning'),
    afternoon: t('timePeriods.afternoon'),
    evening: t('timePeriods.evening'),
    night: t('timePeriods.night'),
  }
  const s = schedule
  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]
  const monthNames = t('calendar.months', {
    returnObjects: true,
  }) as string[]
  const reporters = s.personnel.filter(
    (p) => p.role === PersonnelRole.Reporter,
  )
  const cameramen = s.personnel.filter(
    (p) => p.role === PersonnelRole.Cameraman,
  )
  const directors = s.personnel.filter(
    (p) => p.role === PersonnelRole.Director,
  )

  const names = (list: typeof reporters) =>
    list.map((p) => p.employeeName ?? `#${p.employeeRoleAssignmentId}`).join(', ') || '—'

  return (
    <Modal
      title={t('schedules.details')}
      closeLabel={t('common.close')}
      size="details"
      onClose={onClose}
    >
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[140px_1fr]">
        <dt className="text-slate-500">{t('schedules.program')}</dt>
        <dd className="text-slate-900">{s.programTitle ?? `#${s.programId}`}</dd>

        <dt className="text-slate-500">{t('schedules.workContent')}</dt>
        <dd className="text-slate-900">{s.workContent ?? '—'}</dd>

        <dt className="text-slate-500">{t('schedules.ethiopianDate')}</dt>
        <dd className="text-slate-900">
          {(() => {
            const d = new Date(s.startTime)
            return `${weekdaysFull[localWeekdayIndex(d)]}, ${ethiopianDateLong(d, monthNames)}`
          })()}
        </dd>

        <dt className="text-slate-500">{t('schedules.time')}</dt>
        <dd className="text-slate-900">
          {ethiopianRange(s.startTime, s.endTime, timePeriodLabels)}
        </dd>

        <dt className="text-slate-500">{t('schedules.location')}</dt>
        <dd className="text-slate-900">{s.locationName ?? `#${s.locationId}`}</dd>

        <dt className="text-slate-500">{t('schedules.preparedBy')}</dt>
        <dd className="text-slate-900">{s.preparedBy ?? '—'}</dd>

        <dt className="text-slate-500">{t('schedules.status')}</dt>
        <dd>
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-slate-700">
            {statusLabel(s.status, t)}
          </span>
          {s.statusComment && (
            <div className="text-xs text-slate-500 mt-1">
              {t('schedules.comments')}: {s.statusComment}
            </div>
          )}
        </dd>

        <dt className="text-slate-500">{t('schedules.reporter')}</dt>
        <dd className="text-slate-900">{names(reporters)}</dd>

        <dt className="text-slate-500">{t('schedules.cameraman')}</dt>
        <dd className="text-slate-900">{names(cameramen)}</dd>

        <dt className="text-slate-500">{t('schedules.director')}</dt>
        <dd className="text-slate-900">{names(directors)}</dd>
      </dl>

      {s.approval && (
        <div className="mt-4 p-3 bg-gray-50 rounded-md text-sm">
          <div className="font-medium text-slate-700 mb-1">
            {t('print.review')}
          </div>
          <div className="text-slate-900">
            {s.approval.decision === 1
              ? t('status.approved')
              : s.approval.decision === 2
                ? t('status.rejected')
                : s.approval.decision === 3
                  ? t('status.changesRequested')
                  : `#${s.approval.decision}`}
            {s.approval.comments && (
              <span className="text-slate-600"> — {s.approval.comments}</span>
            )}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {new Date(s.approval.decidedAt).toLocaleString()}
          </div>
        </div>
      )}
    </Modal>
  )
}
