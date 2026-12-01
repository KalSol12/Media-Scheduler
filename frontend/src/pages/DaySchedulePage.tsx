import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import {
  closeDate,
  deleteSchedule,
  getSchedulesByDate,
  reopenDate,
  submitSchedule,
  withdrawSchedule,
} from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { cameramanNames, reporterNames } from '../utils/personnel'
import {
  ecLabel,
  ecWeekdayIndex,
  ethiopianRange,
  parseEcPathParam,
} from '../utils/ethiopian'
import ScheduleDetailsModal from '../components/ScheduleDetailsModal'
import ScheduleForm from '../components/ScheduleForm'
import {
  ScheduleStatus,
  type DailyScheduleEntryDto,
} from '../api/types'

const statusKey: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status.draft',
  [ScheduleStatus.Pending]: 'status.pending',
  [ScheduleStatus.Approved]: 'status.approved',
  [ScheduleStatus.Rejected]: 'status.rejected',
  [ScheduleStatus.Withdrawn]: 'status.withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status.changesRequested',
}

const statusStyle: Record<number, string> = {
  [ScheduleStatus.Draft]: 'bg-gray-100 text-slate-600',
  [ScheduleStatus.Pending]: 'bg-yellow-100 text-yellow-800',
  [ScheduleStatus.Approved]: 'bg-green-100 text-green-800',
  [ScheduleStatus.Rejected]: 'bg-red-100 text-red-800',
  [ScheduleStatus.Withdrawn]: 'bg-gray-100 text-slate-600',
  [ScheduleStatus.ChangesRequested]: 'bg-orange-100 text-orange-800',
}

export default function DaySchedulePage() {
  const { ymd } = useParams<{ ymd: string }>()
  const day = ymd ? parseEcPathParam(ymd) : null
  const { user, isAdmin } = useAuth()
  const { t } = useTranslation()

  const [dayEntries, setDayEntries] = useState<DailyScheduleEntryDto[]>([])
  const [container, setContainer] = useState<{
    id: number
    ecYear: number
    ecMonth: number
    ecDay: number
    isClosed: boolean
    closedAtUtc: string | null
    closedBy: string | null
  } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [containerBusy, setContainerBusy] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<DailyScheduleEntryDto | null>(null)
  const [viewing, setViewing] = useState<DailyScheduleEntryDto | null>(null)

  const refresh = useCallback(async () => {
    if (!day) return
    setLoading(true)
    setError(null)
    try {
      const result = await getSchedulesByDate(day.year, day.month, day.day)
      setDayEntries(result.entries)
      setContainer(result.container)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [day?.year, day?.month, day?.day])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
  }

  const handleDelete = async (id: number) => {
    if (!window.confirm(t('schedules.confirmDelete'))) return
    try {
      await deleteSchedule(id)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const handleSubmitForApproval = async (id: number) => {
    const comment = window.prompt(t('schedules.submitCommentPrompt'))
    if (comment === null) return
    try {
      await submitSchedule(id, comment)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submit failed')
    }
  }

  const handleWithdraw = async (id: number) => {
    const comment = window.prompt(t('schedules.withdrawCommentPrompt'))
    if (comment === null) return
    try {
      await withdrawSchedule(id, comment)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Withdraw failed')
    }
  }

  const isOwnerOrAdmin = (s: DailyScheduleEntryDto) =>
    s.ownerUserId === user?.id || isAdmin
  const canModify = (s: DailyScheduleEntryDto) =>
    (s.status === ScheduleStatus.Draft ||
      s.status === ScheduleStatus.ChangesRequested) &&
    isOwnerOrAdmin(s)

  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]

  const isClosed = container?.isClosed ?? false

  const toggleClosed = async () => {
    if (!day) return
    setContainerBusy(true)
    setError(null)
    try {
      if (isClosed) {
        await reopenDate(day.year, day.month, day.day)
      } else {
        await closeDate(day.year, day.month, day.day)
      }
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setContainerBusy(false)
    }
  }

  const daySchedules = dayEntries

  // Summary: total entries + count per status
  const statusCounts = daySchedules.reduce<Record<number, number>>(
    (acc, s) => {
      acc[s.status] = (acc[s.status] ?? 0) + 1
      return acc
    },
    {},
  )

  if (!day) {
    return (
      <div className="p-6">
        <p className="text-red-600">{t('common.invalidDate')}</p>
        <Link to="/calendar" className="text-indigo-600 hover:underline">
          {t('pages.calendar')}
        </Link>
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Link
          to="/calendar"
          className="text-sm text-indigo-600 hover:underline"
        >
          ← {t('pages.calendar')}
        </Link>
        <h1 className="text-2xl font-semibold text-slate-900">
          {weekdaysFull[ecWeekdayIndex(day)]}, {ecLabel(day)}
        </h1>
        {isClosed && (
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
            {t('daySchedule.closedBadge')}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {isAdmin && (
            <button
              onClick={toggleClosed}
              disabled={containerBusy}
              className={`px-3 py-2 text-sm rounded-md border disabled:opacity-50 ${
                isClosed
                  ? 'border-green-600 text-green-700 hover:bg-green-50'
                  : 'border-red-600 text-red-700 hover:bg-red-50'
              }`}
            >
              {containerBusy
                ? '…'
                : isClosed
                  ? t('daySchedule.reopenDate')
                  : t('daySchedule.closeDate')}
            </button>
          )}
          {!isClosed && (
            <button
              onClick={() => {
                setEditing(null)
                setShowForm(true)
              }}
              className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-500"
            >
              {t('schedules.addMySchedule')}
            </button>
          )}
        </div>
      </div>

      {/* Day summary: total entries + per-status counts */}
      {!loading && daySchedules.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-slate-700">
            {t('daySchedule.totalEntries', { count: daySchedules.length })}
          </span>
          {Object.keys(statusKey).map((v) => {
            const count = statusCounts[Number(v)] ?? 0
            if (count === 0) return null
            return (
              <span
                key={v}
                className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusStyle[Number(v)]}`}
              >
                {t(statusKey[Number(v)])}: {count}
              </span>
            )
          })}
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md">
          {error}
        </div>
      )}

      {showForm && (
        <ScheduleForm
          lockEcDate={day}
          showCameramen={isAdmin}
          initial={editing ?? undefined}
          onSaved={async () => {
            closeForm()
            await refresh()
          }}
          onCancel={closeForm}
        />
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-600">#</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('schedules.contentProgram')}
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('schedules.location')}
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('schedules.time')}
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('schedules.reporter')}
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('schedules.cameraman')}
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('schedules.preparedBy')}
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('schedules.status')}
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('common.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : daySchedules.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-slate-500">
                  {t('schedules.noSchedules')}
                </td>
              </tr>
            ) : (
              daySchedules.map((s, idx) => (
                <tr key={s.id} className="border-b border-gray-100">
                  <td className="px-3 py-2 text-slate-800">{idx + 1}</td>
                  <td className="px-3 py-2 text-slate-800">
                    <div>{s.programTitle ?? `#${s.programId}`}</div>
                    {s.workContent && (
                      <div className="text-xs text-slate-500">
                        {s.workContent}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-slate-800">
                    {s.locationName ?? `#${s.locationId}`}
                  </td>
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                    {ethiopianRange(s.startTime, s.endTime)}
                  </td>
                  <td className="px-3 py-2 text-slate-800">
                    {reporterNames(s) || '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-800">
                    {cameramanNames(s) || '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-800">
                    {s.preparedBy ?? '—'}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusStyle[s.status] ?? 'bg-gray-100'}`}
                    >
                      {statusKey[s.status] ? t(statusKey[s.status]) : s.status}
                    </span>
                    {s.statusComment && (
                      <div className="text-xs text-slate-400 mt-0.5 max-w-[160px] truncate">
                        {s.statusComment}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-2 items-center whitespace-nowrap">
                      <button
                        onClick={() => setViewing(s)}
                        className="text-slate-600 hover:underline"
                      >
                        {t('schedules.viewDetails')}
                      </button>
                      {canModify(s) && (
                        <button
                          onClick={() => {
                            setEditing(s)
                            setShowForm(true)
                          }}
                          className="text-indigo-600 hover:underline"
                        >
                          {t('common.edit')}
                        </button>
                      )}
                      {isOwnerOrAdmin(s) &&
                        (s.status === ScheduleStatus.Draft ||
                          s.status === ScheduleStatus.Rejected ||
                          s.status === ScheduleStatus.ChangesRequested) && (
                          <button
                            onClick={() => handleSubmitForApproval(s.id)}
                            className="text-green-600 hover:underline"
                          >
                            {t('schedules.submit')}
                          </button>
                        )}
                      {isOwnerOrAdmin(s) &&
                        (s.status === ScheduleStatus.Draft ||
                          s.status === ScheduleStatus.Pending ||
                          s.status === ScheduleStatus.ChangesRequested) && (
                          <button
                            onClick={() => handleWithdraw(s.id)}
                            className="text-orange-600 hover:underline"
                          >
                            {t('schedules.withdraw')}
                          </button>
                        )}
                      {canModify(s) && (
                        <button
                          onClick={() => handleDelete(s.id)}
                          className="text-red-600 hover:underline"
                        >
                          {t('common.delete')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {viewing && (
        <ScheduleDetailsModal
          schedule={viewing}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}
