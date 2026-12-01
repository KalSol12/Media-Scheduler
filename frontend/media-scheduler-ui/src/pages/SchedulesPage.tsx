import { useCallback, useEffect, useState } from 'react'
import {
  deleteSchedule,
  getSchedules,
  submitSchedule,
  withdrawSchedule,
} from '../api/client'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import { cameramanNames, reporterNames } from '../utils/personnel'
import {
  ethiopianDateLong,
  ethiopianRange,
  localWeekdayIndex,
} from '../utils/ethiopian'
import ScheduleDetailsModal from '../components/ScheduleDetailsModal'
import ScheduleForm from '../components/ScheduleForm'
import { ScheduleStatus, type DailyScheduleEntryDto } from '../api/types'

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

export default function SchedulesPage() {
  const { user, isAdmin } = useAuth()
  const { t } = useTranslation()
  const [statusFilter, setStatusFilter] = useState<number | null>(null)
  const [mineOnly, setMineOnly] = useState(false)
  const [schedules, setSchedules] = useState<DailyScheduleEntryDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<DailyScheduleEntryDto | null>(null)
  const [viewing, setViewing] = useState<DailyScheduleEntryDto | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setSchedules(await getSchedules())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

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

  // Ownership rules mirror the backend: only the creator (or an admin) may
  // modify a schedule, and only while it is a Draft/ChangesRequested.
  const isOwnerOrAdmin = (s: DailyScheduleEntryDto) =>
    s.ownerUserId === user?.id || isAdmin
  const canModify = (s: DailyScheduleEntryDto) =>
    (s.status === ScheduleStatus.Draft ||
      s.status === ScheduleStatus.ChangesRequested) &&
    isOwnerOrAdmin(s)

  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]

  const visibleSchedules = schedules.filter(
    (s) =>
      (statusFilter === null || s.status === statusFilter) &&
      (!mineOnly || s.ownerUserId === user?.id),
  )
  const pendingCount = schedules.filter((s) => s.status === ScheduleStatus.Pending).length
  const approvedCount = schedules.filter((s) => s.status === ScheduleStatus.Approved).length

  return (
    <div className="page-stack schedules-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <p className="page-eyebrow">{t('common.appName')}</p>
          <h1>{t('pages.schedules')}</h1>
          <p className="page-subtitle">{t('pages.schedulesDescription')}</p>
        </div>
        <button
          onClick={() => {
            setEditing(null)
            setShowForm(true)
          }}
          className="app-button app-button--primary"
        >
          <span aria-hidden="true">+</span>
          {t('schedules.newSchedule')}
        </button>
      </div>

      <div className="summary-grid" aria-label={t('pages.schedules')}>
        <div className="summary-card">
          <span className="summary-label">{t('common.all')}</span>
          <strong className="summary-value">{schedules.length}</strong>
        </div>
        <div className="summary-card summary-card--amber">
          <span className="summary-label">{t('status.pending')}</span>
          <strong className="summary-value">{pendingCount}</strong>
        </div>
        <div className="summary-card summary-card--teal">
          <span className="summary-label">{t('status.approved')}</span>
          <strong className="summary-value">{approvedCount}</strong>
        </div>
      </div>

      <div className="filter-toolbar schedule-filters">
        <button
          onClick={() => setStatusFilter(null)}
          aria-pressed={statusFilter === null}
          className={`filter-chip ${statusFilter === null ? 'is-active' : ''}`}
        >
          {t('common.all')}
        </button>
        {Object.entries(statusKey).map(([v]) => (
          <button
            key={v}
            onClick={() =>
              setStatusFilter(statusFilter === Number(v) ? null : Number(v))
            }
            aria-pressed={statusFilter === Number(v)}
            className={`filter-chip ${statusFilter === Number(v) ? 'is-active' : ''}`}
          >
            {t(statusKey[Number(v)])}
          </button>
        ))}
        <label className="filter-checkbox">
          <input
            type="checkbox"
            checked={mineOnly}
            onChange={(e) => setMineOnly(e.target.checked)}
          />
          {t('schedules.mySchedulesOnly')}
        </label>
      </div>

      {error && (
        <div role="alert" className="app-alert app-alert--error">
          {error}
        </div>
      )}

      {showForm && (
        <ScheduleForm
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
        <table className="data-table schedules-table">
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
                {t('schedules.section')}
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
                <td colSpan={10} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : visibleSchedules.length === 0 ? (
              <tr>
                <td colSpan={10}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true">MS</span>
                    <span>{t('schedules.noSchedules')}</span>
                  </div>
                </td>
              </tr>
            ) : (
              visibleSchedules.map((s, idx) => {
                const reporters = reporterNames(s)
                const cameramen = cameramanNames(s)
                return (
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
                      {(() => {
                        const start = new Date(s.startTime)
                        return (
                          <>
                            <div className="text-xs text-slate-500">
                              {weekdaysFull[localWeekdayIndex(start)]},{' '}
                              {ethiopianDateLong(start)}
                            </div>
                            {ethiopianRange(s.startTime, s.endTime)}
                          </>
                        )
                      })()}
                    </td>
                    <td className="px-3 py-2 text-slate-800">—</td>
                    <td className="px-3 py-2 text-slate-800">
                      {reporters || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-800">
                      {cameramen || '—'}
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
                      <div className="flex gap-2 items-center whitespace-nowrap">
                        <button
                          onClick={() => setViewing(s)}
                          className="table-action"
                        >
                          {t('schedules.viewDetails')}
                        </button>
                        {canModify(s) && (
                          <button
                            onClick={() => {
                              setEditing(s)
                              setShowForm(true)
                            }}
                            className="table-action"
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
                              className="table-action"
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
                              className="table-action"
                            >
                              {t('schedules.withdraw')}
                            </button>
                          )}
                        {canModify(s) && (
                          <button
                            onClick={() => handleDelete(s.id)}
                            className="table-action"
                          >
                            {t('common.delete')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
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
