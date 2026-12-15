import { useTranslation } from 'react-i18next'
import { PersonnelRole, type DailyScheduleEntryDto } from '../api/types'
import Modal from './Modal'
import { statusLabel } from './statusLabels'
import {
  ecLabel,
  ecWeekdayIndex,
  ethiopianRange,
  scheduleEcDate,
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
    day: t('timePeriods.day'),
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

  const ec = scheduleEcDate(s.startTime, s.ethiopianDate)
  const statusTone =
    s.status === 2
      ? 'status-pill--approved'
      : s.status === 3
        ? 'status-pill--rejected'
        : s.status === 1
          ? 'status-pill--pending'
          : s.status === 5
            ? 'status-pill--changes'
            : 'status-pill--draft'

  return (
    <Modal
      title={t('schedules.details')}
      closeLabel={t('common.close')}
      size="form"
      onClose={onClose}
    >
      <div className="user-details-card schedule-details-card">
        <div className="user-details-hero">
          <span className="user-details-avatar" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <rect x="3" y="4" width="18" height="17" rx="3" stroke="currentColor" strokeWidth="1.7" />
              <path d="M8 2v4M16 2v4M3 10h18M8 14h3M8 17h5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </span>
          <div className="user-details-identity">
            <h3>{s.programTitle ?? `#${s.programId}`}</h3>
            <p>{s.workContent ?? '—'}</p>
          </div>
          <span className="schedule-details-time" title={t('schedules.registered')}>
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="8.4" stroke="currentColor" strokeWidth="1.7" />
              <path d="M12 7.6V12l2.9 1.9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
            {new Date(s.createdAt).toLocaleString()}
          </span>
          <span className={`user-account-status-badge schedule-details-status ${statusTone}`}>
            {statusLabel(s.status, t)}
          </span>
        </div>

        <section className="user-details-section">
          <div className="user-account-section-heading">
            <h3>{t('schedules.scheduleInformation')}</h3>
          </div>
          <dl className="user-details-grid">
            <div>
              <dt>{t('schedules.ethiopianDate')}</dt>
              <dd>{weekdaysFull[ecWeekdayIndex(ec)]}, {ecLabel(ec, monthNames)}</dd>
            </div>
            <div>
              <dt>{t('schedules.time')}</dt>
              <dd>{ethiopianRange(s.startTime, s.endTime, timePeriodLabels)}</dd>
            </div>
            <div>
              <dt>{t('schedules.location')}</dt>
              <dd>{s.locationName ?? `#${s.locationId}`}</dd>
            </div>
            <div>
              <dt>{t('schedules.preparedBy')}</dt>
              <dd>{s.preparedBy ?? '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="user-details-section user-details-access">
          <h3>{t('schedules.productionTeam')}</h3>
          <div className="user-details-role-grid">
            <div>
              <h4>{t('schedules.reporter')}</h4>
              <div className="role-pill-group">
                {reporters.length
                  ? reporters.map((p) => (
                      <span key={p.employeeRoleAssignmentId} className="role-pill role-pill--reporter">
                        {p.employeeName ?? `#${p.employeeRoleAssignmentId}`}
                      </span>
                    ))
                  : '—'}
              </div>
            </div>
            <div>
              <h4>{t('schedules.cameraman')}</h4>
              <div className="role-pill-group">
                {cameramen.length
                  ? cameramen.map((p) => (
                      <span key={p.employeeRoleAssignmentId} className="role-pill role-pill--cameraman">
                        {p.employeeName ?? `#${p.employeeRoleAssignmentId}`}
                      </span>
                    ))
                  : '—'}
              </div>
            </div>
            <div>
              <h4>{t('schedules.director')}</h4>
              <div className="role-pill-group">
                {directors.length
                  ? directors.map((p) => (
                      <span key={p.employeeRoleAssignmentId} className="role-pill role-pill--director">
                        {p.employeeName ?? `#${p.employeeRoleAssignmentId}`}
                      </span>
                    ))
                  : '—'}
              </div>
            </div>
          </div>
        </section>
      </div>
    </Modal>
  )
}
