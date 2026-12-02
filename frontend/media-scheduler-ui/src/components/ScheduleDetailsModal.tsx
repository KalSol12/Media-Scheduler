import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { PersonnelRole, type DailyScheduleEntryDto } from '../api/types'
import { statusLabel } from './statusLabels'
import {
  ethiopianDateLong,
  ethiopianRange,
  localWeekdayIndex,
} from '../utils/ethiopian'

export default function ScheduleDetailsModal({
  schedule,
  onClose,
}: {
  schedule: DailyScheduleEntryDto
  onClose: () => void
}) {
  const { t } = useTranslation()
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    const dialog = dialogRef.current
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialog) return

      const focusableElements = Array.from(
        dialog.querySelectorAll<HTMLElement>(focusableSelector),
      ).filter((element) => element.getClientRects().length > 0)
      const firstElement = focusableElements[0]
      const lastElement = focusableElements[focusableElements.length - 1]
      if (!firstElement || !lastElement) return

      if (!dialog.contains(document.activeElement)) {
        event.preventDefault()
        ;(event.shiftKey ? lastElement : firstElement).focus()
      } else if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault()
        lastElement.focus()
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault()
        firstElement.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  const s = schedule
  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]
  const reporters = s.personnel.filter(
    (p) => p.role === PersonnelRole.Reporter,
  )
  const cameramen = s.personnel.filter(
    (p) => p.role === PersonnelRole.Cameraman,
  )

  const names = (list: typeof reporters) =>
    list.map((p) => p.employeeName ?? `#${p.employeeRoleAssignmentId}`).join(', ') || '—'

  return (
    <div
      role="presentation"
      className="detail-modal-backdrop fixed inset-0 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-details-title"
        className="detail-modal bg-white max-w-lg w-full max-h-[85vh] overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 id="schedule-details-title" className="text-lg font-semibold text-slate-900">
            {t('schedules.details')}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="text-slate-400 hover:text-slate-600 text-xl leading-none"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-slate-500">{t('schedules.program')}</dt>
          <dd className="text-slate-900">{s.programTitle ?? `#${s.programId}`}</dd>

          <dt className="text-slate-500">{t('schedules.workContent')}</dt>
          <dd className="text-slate-900">{s.workContent ?? '—'}</dd>

          <dt className="text-slate-500">{t('schedules.ethiopianDate')}</dt>
          <dd className="text-slate-900">
            {(() => {
              const d = new Date(s.startTime)
              return `${weekdaysFull[localWeekdayIndex(d)]}, ${ethiopianDateLong(d)}`
            })()}
          </dd>

          <dt className="text-slate-500">{t('schedules.time')}</dt>
          <dd className="text-slate-900">
            {ethiopianRange(s.startTime, s.endTime)}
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
      </div>
    </div>
  )
}
