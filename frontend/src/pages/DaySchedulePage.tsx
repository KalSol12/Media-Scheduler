import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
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
import ScheduleActionsSelect from '../components/ScheduleActionsSelect'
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
  [ScheduleStatus.Draft]: 'status-pill--draft',
  [ScheduleStatus.Pending]: 'status-pill--pending',
  [ScheduleStatus.Approved]: 'status-pill--approved',
  [ScheduleStatus.Rejected]: 'status-pill--rejected',
  [ScheduleStatus.Withdrawn]: 'status-pill--withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status-pill--changes',
}

export default function DaySchedulePage() {
  const { ymd } = useParams<{ ymd: string }>()
  const navigate = useNavigate()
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
  const [statusFilter, setStatusFilter] = useState<number | null>(null)
  const [mineOnly, setMineOnly] = useState(false)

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

  const daySchedules = dayEntries.filter(
    (s) =>
      (statusFilter === null || s.status === statusFilter) &&
      (!mineOnly || s.ownerUserId === user?.id),
  )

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
    <div className="page-stack day-schedule-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="page-back-link"
          >
            ← {t('common.back')}
          </button>
          <p className="page-eyebrow">{t('common.appName')}</p>
          <h1>{weekdaysFull[ecWeekdayIndex(day)]}, {ecLabel(day)}</h1>
          {isClosed && (
            <span className="status-pill status-pill--rejected">
              {t('daySchedule.closedBadge')}
            </span>
          )}
        </div>
        <div className="page-heading-actions">
          {isAdmin && (
            <button
              onClick={toggleClosed}
              disabled={containerBusy}
              className={`app-button ${isClosed ? 'app-button--secondary' : 'app-button--danger'}`}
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
              className="app-button app-button--primary"
            >
              {t('schedules.addMySchedule')}
            </button>
          )}
        </div>
      </div>

      {/* Day summary: total entries + per-status counts */}
      {!loading && daySchedules.length > 0 && (
        <div className="day-summary">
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

      <div className="filter-toolbar schedule-filters">
        <div className="filter-select-group">
          <label htmlFor="day-status-filter" className="filter-select-label">
            {t('schedules.status')}
          </label>
          <select
            id="day-status-filter"
            value={statusFilter === null ? '' : String(statusFilter)}
            onChange={(e) =>
              setStatusFilter(e.target.value === '' ? null : Number(e.target.value))
            }
            className="filter-select"
          >
            <option value="">{t('common.all')}</option>
            {Object.keys(statusKey).map((v) => (
              <option key={v} value={v}>
                {t(statusKey[Number(v)])}
              </option>
            ))}
          </select>
        </div>
        <label className="filter-checkbox">
          <input
            type="checkbox"
            checked={mineOnly}
            onChange={(e) => setMineOnly(e.target.checked)}
          />
          {t('schedules.mySchedulesOnly')}
        </label>
      </div>

      {error && <div role="alert" className="app-alert app-alert--error">{error}</div>}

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

      <div className="surface-card table-scroll">
        <table className="data-table">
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
                <td colSpan={9}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true">MS</span>
                    <span>{t('schedules.noSchedules')}</span>
                  </div>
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
                      className={`status-pill ${statusStyle[s.status] ?? 'status-pill--draft'}`}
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
                    <ScheduleActionsSelect
                      onView={() => setViewing(s)}
                      onEdit={
                        canModify(s)
                          ? () => {
                              setEditing(s)
                              setShowForm(true)
                            }
                          : undefined
                      }
                      onSubmit={
                        isOwnerOrAdmin(s) &&
                        (s.status === ScheduleStatus.Draft ||
                          s.status === ScheduleStatus.Rejected ||
                          s.status === ScheduleStatus.ChangesRequested)
                          ? () => handleSubmitForApproval(s.id)
                          : undefined
                      }
                      onWithdraw={
                        isOwnerOrAdmin(s) &&
                        (s.status === ScheduleStatus.Draft ||
                          s.status === ScheduleStatus.Pending ||
                          s.status === ScheduleStatus.ChangesRequested)
                          ? () => handleWithdraw(s.id)
                          : undefined
                      }
                      onDelete={canModify(s) ? () => handleDelete(s.id) : undefined}
                    />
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
