import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { getCameramanReservationsByDate, getSchedules } from '../api/client'
import {
  ScheduleStatus,
  type CameramanReservation,
  type DailyScheduleEntryDto,
} from '../api/types'
import { cameramanNames, reporterNames } from '../utils/personnel'
import {
  ecLabel,
  ethiopianRange,
  ethiopianToday,
  parseEcPathParam,
  sameEcDay,
  type EcTimePeriodLabels,
} from '../utils/ethiopian'

const statusKey: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status.draft',
  [ScheduleStatus.Pending]: 'status.pending',
  [ScheduleStatus.Approved]: 'status.approved',
  [ScheduleStatus.Rejected]: 'status.rejected',
  [ScheduleStatus.Withdrawn]: 'status.withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status.changesRequested',
}

export default function PrintSchedulePage() {
  const { t } = useTranslation()
  const timePeriodLabels: EcTimePeriodLabels = {
    day: t('timePeriods.day'),
    night: t('timePeriods.night'),
  }
  const monthNames = t('calendar.months', {
    returnObjects: true,
  }) as string[]
  const [params] = useSearchParams()
  const dateParam = params.get('date') // EC date as YYYY-MM-DD
  const target = (dateParam ? parseEcPathParam(dateParam) : null) ?? ethiopianToday()

  const [rows, setRows] = useState<DailyScheduleEntryDto[]>([])
  const [reservations, setReservations] = useState<CameramanReservation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      getSchedules(),
      getCameramanReservationsByDate(target.year, target.month, target.day),
    ])
      .then(([all, reserved]) => {
        const day = all
          .filter((s) => sameEcDay(s.startTime, target, s.ethiopianDate))
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
        setRows(day)
        setReservations(reserved)
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : 'Failed to load'),
      )
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateParam])

  const dateLabel = ecLabel(target, monthNames)

  return (
    <div className="print-page max-w-5xl mx-auto p-4 sm:p-6 bg-white">
      <div className="print-hidden flex flex-wrap items-center justify-between gap-3 mb-4">
        <button
          onClick={() => window.print()}
          className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-500"
        >
          {t('common.print')}
        </button>
        <span className="text-sm text-slate-500">
          {t('print.hint')}
        </span>
      </div>

      <div className="text-center mb-6">
        <img
          src="/mk-logo.png"
          alt=""
          className="mx-auto mb-2 h-16 w-16 object-contain"
        />
        <h1 className="text-xl font-bold text-slate-900">
          {t('pages.printSchedule')}
        </h1>
        <p className="text-sm text-slate-600 mt-1">{dateLabel}</p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md">
          {error}
        </div>
      )}
      {loading && <div className="text-slate-500">{t('common.loading')}</div>}

      <div className="table-scroll">
        <table className="w-full min-w-[680px] text-sm border-collapse border border-gray-400">
        <thead>
          <tr className="bg-gray-100">
            {[
              'ተ.ቁ',
              t('schedules.program'),
              t('schedules.workContent'),
              t('schedules.time'),
              t('schedules.location'),
              t('schedules.reporter'),
              t('schedules.cameraman'),
              t('schedules.preparedBy'),
              t('print.review'),
            ].map((h) => (
              <th
                key={h}
                className="border border-gray-400 px-2 py-1.5 text-left font-semibold"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && reservations.length === 0 && !loading && (
            <tr>
              <td colSpan={9} className="border border-gray-400 px-3 py-6 text-center text-slate-500">
                {t('print.noSchedules')}
              </td>
            </tr>
          )}
          {rows.map((s, idx) => {
            const reporters = reporterNames(s)
            const cameramen = cameramanNames(s)
            const review = s.approval
              ? `${s.approval.decision === 1
                  ? t('status.approved')
                  : s.approval.decision === 3
                    ? t('status.changesRequested')
                    : t('status.rejected')}${
                  s.approval.comments ? ` — ${s.approval.comments}` : ''
                }`
              : ''
            return (
              <tr key={s.id} className="align-top">
                <td className="border border-gray-400 px-2 py-1.5 text-center">
                  {idx + 1}
                </td>
                <td className="border border-gray-400 px-2 py-1.5">
                  {s.programTitle ?? `#${s.programId}`}
                </td>
                <td className="border border-gray-400 px-2 py-1.5">
                  {s.workContent ?? '—'}
                </td>
                <td className="border border-gray-400 px-2 py-1.5 whitespace-nowrap">
                  {ethiopianRange(
                    s.startTime,
                    s.endTime,
                    timePeriodLabels,
                  )}
                </td>
                <td className="border border-gray-400 px-2 py-1.5">
                  {s.locationName ?? `#${s.locationId}`}
                </td>
                <td className="border border-gray-400 px-2 py-1.5">
                  {reporters || '—'}
                </td>
                <td className="border border-gray-400 px-2 py-1.5">
                  {cameramen || '—'}
                </td>
                <td className="border border-gray-400 px-2 py-1.5">
                  {s.preparedBy ?? '—'}
                </td>
                <td className="border border-gray-400 px-2 py-1.5">
                  {review || (statusKey[s.status] ? t(statusKey[s.status]) : s.status)}
                </td>
              </tr>
            )
          })}
          {reservations.map((r, idx) => (
            <tr key={`res-${r.id}`} className="align-top">
              <td className="border border-gray-400 px-2 py-1.5 text-center">
                {rows.length + idx + 1}
              </td>
              <td className="border border-gray-400 px-2 py-1.5">
                {t('cameramanReservations.standby')} ({t('schedules.cameraman')})
              </td>
              <td className="border border-gray-400 px-2 py-1.5">
                {r.notes ?? '—'}
              </td>
              <td className="border border-gray-400 px-2 py-1.5 whitespace-nowrap">
                {r.isWholeDay
                  ? t('cameramanReservations.wholeDay')
                  : ethiopianRange(r.startTime, r.endTime, timePeriodLabels)}
              </td>
              <td className="border border-gray-400 px-2 py-1.5">
                {r.locationName ?? '—'}
              </td>
              <td className="border border-gray-400 px-2 py-1.5">—</td>
              <td className="border border-gray-400 px-2 py-1.5">
                {r.employeeName ?? `#${r.employeeId}`}
              </td>
              <td className="border border-gray-400 px-2 py-1.5">
                {r.createdBy ?? '—'}
              </td>
              <td className="border border-gray-400 px-2 py-1.5">
                {r.isAssigned
                  ? t('cameramanReservations.assigned')
                  : t('cameramanReservations.available')}
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
        <span>{t('print.printedAt', { date: new Date().toLocaleString() })}</span>
        <span>{t('common.appName')}</span>
      </div>
    </div>
  )
}
