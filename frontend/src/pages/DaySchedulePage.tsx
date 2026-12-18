import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  cancelCameramanReservation,
  deleteSchedule,
  getEmployees,
  getLocations,
  getPrograms,
  getRoleAssignments,
  getSchedulesByDate,
  submitSchedule,
  withdrawSchedule,
} from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { cameramanNames, directorNames, reporterNames } from '../utils/personnel'
import Modal from '../components/Modal'
import { TablePagination, TableSearch } from '../components/TableControls'
import {
  ecLabel,
  ecPathParam,
  ecWeekdayIndex,
  ethiopianRange,
  parseEcPathParam,
  type EcTimePeriodLabels,
} from '../utils/ethiopian'
import ScheduleActionsSelect from '../components/ScheduleActionsSelect'
import ScheduleDetailsModal from '../components/ScheduleDetailsModal'
import ScheduleForm, {
  type ScheduleFormOptions,
} from '../components/ScheduleForm'
import { CameramanReservationForm } from '../components/CameramanReservations'
import {
  FilterDropdown,
  StatusFilterIcon,
} from '../components/schedulePickers'
import ConfirmDialog, { type ConfirmDialogAction } from '../components/ConfirmDialog'
import {
  ScheduleStatus,
  type CameramanReservation,
  type DailyScheduleEntryDto,
} from '../api/types'
// C:\Users\tenki\MediaScheduler\frontend\src\i18n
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

const getStatusPillClass = (s: DailyScheduleEntryDto) =>
  s.isReserve ? 'status-pill--reserve' : statusStyle[s.status] ?? 'status-pill--draft'

export default function DaySchedulePage() {
  const { ymd } = useParams<{ ymd: string }>()
  const navigate = useNavigate()
  const day = ymd ? parseEcPathParam(ymd) : null
  const { user, isAdmin, isViewOnly } = useAuth()
  const { t } = useTranslation()
  const timePeriodLabels: EcTimePeriodLabels = {
    day: t('timePeriods.day'),
    night: t('timePeriods.night'),
  }

  const [dayEntries, setDayEntries] = useState<DailyScheduleEntryDto[]>([])
  const [reservations, setReservations] = useState<CameramanReservation[]>([])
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
  const [formOptions, setFormOptions] = useState<ScheduleFormOptions | null>(
    null,
  )
  const [formOptionsLoading, setFormOptionsLoading] = useState(false)
  const [formOptionsError, setFormOptionsError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [showReservationForm, setShowReservationForm] = useState(false)
  const [editingReservation, setEditingReservation] =
    useState<CameramanReservation | null>(null)
  const [reservationToCancel, setReservationToCancel] =
    useState<CameramanReservation | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [editing, setEditing] = useState<DailyScheduleEntryDto | null>(null)
  const [viewing, setViewing] = useState<DailyScheduleEntryDto | null>(null)
  const [statusFilter, setStatusFilter] = useState<number | 'reserve' | null>(null)
  const [tableSearch, setTableSearch] = useState('')
  const [tablePage, setTablePage] = useState(1)
  const [tableSort, setTableSort] = useState('time')
  const [tableSortDesc, setTableSortDesc] = useState(false)
  const tablePageSize = 10
  const [commentTarget, setCommentTarget] = useState<{ id: number; action: 'submit' | 'withdraw' } | null>(null)
  const [comment, setComment] = useState('')
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean
    action: ConfirmDialogAction
    targetId: number | null
    targetName: string
  }>({ isOpen: false, action: 'delete', targetId: null, targetName: '' })

  const refresh = useCallback(async () => {
    if (!day) return
    setLoading(true)
    setError(null)
    try {
      const result = await getSchedulesByDate(day.year, day.month, day.day)
      setDayEntries(result.entries)
      setReservations(result.reservations ?? [])
      setContainer(result.container)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [day?.year, day?.month, day?.day])

  const loadFormOptions = useCallback(async () => {
    setFormOptionsLoading(true)
    setFormOptionsError(null)
    try {
      const [programs, locations, roleAssignments, employees] =
        await Promise.all([
          getPrograms(),
          getLocations(),
          getRoleAssignments(),
          getEmployees(),
        ])
      setFormOptions({ programs, locations, roleAssignments, employees })
    } catch (err) {
      setFormOptionsError(
        err instanceof Error ? err.message : t('common.loadFailed'),
      )
    } finally {
      setFormOptionsLoading(false)
    }
  }, [t])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!isViewOnly) void loadFormOptions()
  }, [isViewOnly, loadFormOptions])

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
  }

  const closeReservationForm = () => {
    setShowReservationForm(false)
    setEditingReservation(null)
  }

  const handleConfirmCancelReservation = async () => {
    if (!reservationToCancel) return
    try {
      await cancelCameramanReservation(reservationToCancel.id, cancelReason)
      setReservationToCancel(null)
      setCancelReason('')
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed')
    }
  }

  const handleDelete = async (id: number) => {
    const schedule = daySchedules.find((s) => s.id === id)
    if (!schedule) return
    setConfirmDialog({
      isOpen: true,
      action: 'delete',
      targetId: id,
      targetName: schedule.programTitle ?? `#${schedule.programId}`,
    })
  }

  const handleConfirmDelete = async () => {
    if (!confirmDialog.targetId) return
    try {
      await deleteSchedule(confirmDialog.targetId)
      await refresh()
      setConfirmDialog({ isOpen: false, action: 'delete', targetId: null, targetName: '' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const handleSubmitForApproval = async (id: number) => {
    setComment('')
    setCommentTarget({ id, action: 'submit' })
  }

  const handleWithdraw = async (id: number) => {
    setComment('')
    setCommentTarget({ id, action: 'withdraw' })
  }

  const handleCommentSubmit = async () => {
    if (!commentTarget) return
    try {
      if (commentTarget.action === 'submit') {
        await submitSchedule(commentTarget.id, comment)
      } else {
        await withdrawSchedule(commentTarget.id, comment)
      }
      setCommentTarget(null)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed')
    }
  }

  const isOwnerOrAdmin = (s: DailyScheduleEntryDto) =>
    !isViewOnly && (s.ownerUserId === user?.id || isAdmin)
  const canModify = (s: DailyScheduleEntryDto) => {
    if (!isOwnerOrAdmin(s)) return false
    // Admins can edit reserves to convert them to programs
    if (s.isReserve && isAdmin) return true
    if (s.status === ScheduleStatus.Approved) return isAdmin
    // Owner can edit/delete Pending, Draft, ChangesRequested
    // Admin can edit/delete any status
    return s.status === ScheduleStatus.Draft ||
      s.status === ScheduleStatus.ChangesRequested ||
      s.status === ScheduleStatus.Pending ||
      s.status === ScheduleStatus.Withdrawn
  }

  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]
  const monthNames = t('calendar.months', {
    returnObjects: true,
  }) as string[]

  const isClosed = container?.isClosed ?? false

  const daySchedules = dayEntries.filter((s) => {
    if (statusFilter === null) return true
    if (statusFilter === 'reserve') return s.isReserve
    return s.status === statusFilter
  })
  const filteredSchedules = useMemo(() => {
    const query = tableSearch.trim().toLocaleLowerCase()
    const filtered = daySchedules.filter((s) => !query || [s.programTitle, s.workContent, s.locationName, reporterNames(s), cameramanNames(s), directorNames(s), s.preparedBy, s.statusComment].join(' ').toLocaleLowerCase().includes(query))
    const sortValue = (s: DailyScheduleEntryDto) =>
      tableSort === 'program'
        ? (s.programTitle ?? '').toLocaleLowerCase()
        : tableSort === 'location'
          ? (s.locationName ?? '').toLocaleLowerCase()
          : tableSort === 'status'
            ? String(s.status)
            : s.startTime
    return [...filtered].sort(
      (a, b) =>
        sortValue(a).localeCompare(sortValue(b), undefined, { numeric: true, sensitivity: 'base' }) *
        (tableSortDesc ? -1 : 1),
    )
  }, [daySchedules, tableSearch, tableSort, tableSortDesc])
  const pageSchedules = filteredSchedules.slice((tablePage - 1) * tablePageSize, tablePage * tablePageSize)

  // Summary: total entries + count per status + reserves
  const statusCounts = daySchedules.reduce<Record<number, number>>(
    (acc, s) => {
      acc[s.status] = (acc[s.status] ?? 0) + 1
      return acc
    },
    {},
  )
  const reserveCount = daySchedules.filter((s) => s.isReserve).length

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

  const renderActions = (s: DailyScheduleEntryDto) => (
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
  )

  return (
    <div className="page-stack day-schedule-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <div className="page-heading-title-row">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="page-back-link"
              aria-label={t('common.back')}
              title={t('common.back')}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 12H5" />
                <path d="M12 19l-7-7 7-7" />
              </svg>
            </button>
            <h1>{weekdaysFull[ecWeekdayIndex(day)]}, {ecLabel(day, monthNames)}</h1>
          </div>
          {isClosed && (
            <span className="status-pill status-pill--rejected">
              {t('daySchedule.closedBadge')}
            </span>
          )}
        </div>
        <div className="page-heading-actions">
          {isAdmin && !showForm && (
            <button
              type="button"
              onClick={() => navigate(`/print/schedule?date=${ecPathParam(day)}`)}
              className="app-button app-button--secondary"
            >
              {t('calendar.printReport')}
            </button>
          )}
          {!showForm && !isClosed && !isViewOnly && (
            <>
              <button
                onClick={() => {
                  setEditing(null)
                  setShowForm(true)
                }}
                className="app-button app-button--primary"
              >
                {t('schedules.addSchedule')}
              </button>
              {isAdmin && (
                <button
                  onClick={() => {
                    setEditingReservation(null)
                    setShowReservationForm(true)
                  }}
                  className="app-button app-button--secondary"
                >
                  {t('cameramanReservations.add')}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Day summary: total entries + per-status stat cards */}
      {!loading && (
        <div className="approval-stat-grid day-stat-grid">
          <div className="approval-stat-card approval-stat--total">
            <span className="approval-stat-value">{daySchedules.length}</span>
            <span className="approval-stat-label">{t('daySchedule.totalLabel')}</span>
          </div>
          {Object.keys(statusKey).map((v) => {
            const count = statusCounts[Number(v)] ?? 0
            if (count === 0) return null
            return (
              <div key={v} className={`approval-stat-card day-stat--${statusStyle[Number(v)]}`}>
                <span className="approval-stat-value">{count}</span>
                <span className="approval-stat-label">{t(statusKey[Number(v)])}</span>
              </div>
            )
          })}
        </div>
      )}

      {!loading && (
        <div className="filter-toolbar day-schedule-filters">
          <TableSearch value={tableSearch} onChange={(value) => { setTableSearch(value); setTablePage(1) }} />
          <FilterDropdown
            label={t('schedules.status')}
            icon={<StatusFilterIcon />}
            value={statusFilter === null ? '' : String(statusFilter)}
            options={[
              ...Object.keys(statusKey).map((v) => ({
                value: v,
                label: t(statusKey[Number(v)]),
              })),
              ...(reserveCount > 0 ? [{ value: 'reserve', label: t('schedules.reserve') }] : []),
            ]}
            allLabel={t('calendar.allStatuses')}
            onChange={(next) => { setStatusFilter(next === '' ? null : (next === 'reserve' ? 'reserve' : Number(next))); setTablePage(1) }}
          />
          {reserveCount > 0 && (
            <span className="status-pill status-pill--reserve">
              {t('schedules.reserve')}: {reserveCount}
            </span>
          )}
        </div>
      )}

      {error && <div role="alert" className="app-alert app-alert--error">{error}</div>}

      {showForm && (
        <Modal
          title={editing ? t('schedules.editSchedule') : t('schedules.newSchedule')}
          closeLabel={t('common.close')}
          size="form"
          onClose={closeForm}
        >
          {formOptions ? (
            <ScheduleForm
              lockEcDate={day}
              showCameramen={isAdmin}
              initial={editing ?? undefined}
              options={formOptions}
              onSaved={async () => {
                closeForm()
                await refresh()
              }}
              onCancel={closeForm}
            />
          ) : formOptionsLoading ? (
            <div className="py-4 text-sm text-slate-500" role="status">
              {t('common.loading')}
            </div>
          ) : (
            <div className="space-y-3">
              <div role="alert" className="app-alert app-alert--error">
                {formOptionsError ?? t('common.loadFailed')}
              </div>
              <button
                type="button"
                onClick={() => void loadFormOptions()}
                className="app-button app-button--secondary"
              >
                {t('common.retry')}
              </button>
            </div>
          )}
        </Modal>
      )}

      {showReservationForm && (
        <Modal
          title={
            editingReservation
              ? t('cameramanReservations.edit')
              : t('cameramanReservations.add')
          }
          closeLabel={t('common.close')}
          size="form"
          onClose={closeReservationForm}
        >
          {formOptions ? (
            <CameramanReservationForm
              date={day}
              reservation={editingReservation}
              options={{
                roleAssignments: formOptions.roleAssignments,
                employees: formOptions.employees,
                programs: dayEntries,
                locations: formOptions.locations,
              }}
              onSuccess={async () => {
                closeReservationForm()
                await refresh()
              }}
              onCancel={closeReservationForm}
            />
          ) : formOptionsLoading ? (
            <div className="py-4 text-sm text-slate-500" role="status">
              {t('common.loading')}
            </div>
          ) : (
            <div className="space-y-3">
              <div role="alert" className="app-alert app-alert--error">
                {formOptionsError ?? t('common.loadFailed')}
              </div>
              <button
                type="button"
                onClick={() => void loadFormOptions()}
                className="app-button app-button--secondary"
              >
                {t('common.retry')}
              </button>
            </div>
          )}
        </Modal>
      )}

      {commentTarget && (
        <div className="comment-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCommentTarget(null) }}>
          <form className="comment-dialog surface-card" role="dialog" aria-modal="true" aria-labelledby="schedule-comment-title" onSubmit={(event) => { event.preventDefault(); void handleCommentSubmit() }}>
            <div className="comment-dialog-header">
              <div>
                <p className="page-eyebrow">{t('common.appName')}</p>
                <h2 id="schedule-comment-title">{commentTarget.action === 'submit' ? t('schedules.submit') : t('schedules.withdraw')}</h2>
              </div>
              <button type="button" className="schedule-form-close" aria-label={t('common.close')} onClick={() => setCommentTarget(null)}>×</button>
            </div>
            <div className="comment-dialog-body">
              <p>{t(commentTarget.action === 'submit' ? 'schedules.submitCommentPrompt' : 'schedules.withdrawCommentPrompt')}</p>
              <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={4} autoFocus placeholder={t('schedules.commentPlaceholder')} />
            </div>
            <div className="comment-dialog-actions">
              <button type="button" className="app-button app-button--secondary" onClick={() => setCommentTarget(null)}>{t('common.cancel')}</button>
              <button type="submit" className="app-button app-button--primary">{t(commentTarget.action === 'submit' ? 'schedules.submit' : 'schedules.withdraw')}</button>
            </div>
          </form>
        </div>
      )}

      {reservationToCancel && (
        <div className="comment-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReservationToCancel(null) }}>
          <form className="comment-dialog surface-card" role="dialog" aria-modal="true" aria-labelledby="reservation-cancel-title" onSubmit={(event) => { event.preventDefault(); void handleConfirmCancelReservation() }}>
            <div className="comment-dialog-header">
              <div>
                <p className="page-eyebrow">{t('cameramanReservations.standby')}</p>
                <h2 id="reservation-cancel-title">{t('cameramanReservations.cancelTitle')}</h2>
              </div>
              <button type="button" className="schedule-form-close" aria-label={t('common.close')} onClick={() => setReservationToCancel(null)}>×</button>
            </div>
            <div className="comment-dialog-body">
              <p>{t('cameramanReservations.cancelPrompt', { name: reservationToCancel.employeeName ?? '' })}</p>
              <textarea value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} rows={3} autoFocus placeholder={t('cameramanReservations.cancelReasonPlaceholder')} />
            </div>
            <div className="comment-dialog-actions">
              <button type="button" className="app-button app-button--secondary" onClick={() => setReservationToCancel(null)}>{t('common.cancel')}</button>
              <button type="submit" className="app-button app-button--primary">{t('cameramanReservations.cancel')}</button>
            </div>
          </form>
        </div>
      )}
      <div className="mobile-card-list">
        {loading ? (
          <div className="surface-card mobile-card-empty">{t('common.loading')}</div>
        ) : filteredSchedules.length === 0 && reservations.length === 0 ? (
          <div className="surface-card mobile-card-empty">
            <div className="table-empty-state" role="status">
              <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
              <span>{t('schedules.noSchedules')}</span>
            </div>
          </div>
        ) : (
          <>
            {pageSchedules.map((s) => (
            <article key={s.id} className="surface-card mobile-data-card">
              <div className="mobile-data-card-head">
                <div className="mobile-data-card-title">
                  <h3>{s.isReserve ? `(${t('schedules.reserve')}) ` : ''}{s.programTitle ?? `#${s.programId}`}</h3>
                  {s.workContent && <p>{s.workContent}</p>}
                </div>
                <span className={`status-pill ${getStatusPillClass(s)}`}>
                  {s.isReserve ? t('schedules.reserve') : (statusKey[s.status] ? t(statusKey[s.status]) : s.status)}
                </span>
              </div>
              <dl className="mobile-data-card-grid">
                <div>
                  <dt>{t('schedules.time')}</dt>
                  <dd>
                    {ethiopianRange(
                      s.startTime,
                      s.endTime,
                      timePeriodLabels,
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{t('schedules.location')}</dt>
                  <dd>{s.locationName ?? `#${s.locationId}`}</dd>
                </div>
                <div>
                  <dt>{t('schedules.reporter')}</dt>
                  <dd>{reporterNames(s) || '—'}</dd>
                </div>
                <div>
                  <dt>{t('schedules.cameraman')}</dt>
                  <dd>{cameramanNames(s) || '—'}</dd>
                </div>
                <div>
                  <dt>{t('schedules.director')}</dt>
                  <dd>{directorNames(s) || '—'}</dd>
                </div>
                <div>
                  <dt>{t('schedules.preparedBy')}</dt>
                  <dd>{s.preparedBy ?? '—'}</dd>
                </div>
                {s.statusComment && (
                  <div className="mobile-data-card-span">
                    <dt>{t('schedules.comments')}</dt>
                    <dd>{s.statusComment}</dd>
                  </div>
                )}
              </dl>
              <div className="mobile-data-card-actions">
                {renderActions(s)}
              </div>
            </article>
            ))}
            {reservations.map((r) => (
              <article
                key={`res-${r.id}`}
                className="surface-card mobile-data-card mobile-data-card--reserve"
              >
                <div className="mobile-data-card-head">
                  <div className="mobile-data-card-title">
                    <h3>
                      {t('cameramanReservations.standby')} ·{' '}
                      {r.employeeName ?? `#${r.employeeId}`}
                    </h3>
                    {r.notes && <p>{r.notes}</p>}
                  </div>
                  <span
                    className={`status-pill ${
                      r.isAssigned ? 'status-pill--pending' : 'status-pill--approved'
                    }`}
                  >
                    {r.isAssigned
                      ? t('cameramanReservations.assigned')
                      : t('cameramanReservations.available')}
                  </span>
                </div>
                <dl className="mobile-data-card-grid">
                  <div>
                    <dt>{t('schedules.time')}</dt>
                    <dd>
                      {r.isWholeDay
                        ? t('cameramanReservations.wholeDay')
                        : ethiopianRange(
                            r.startTime,
                            r.endTime,
                            timePeriodLabels,
                          )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('schedules.cameraman')}</dt>
                    <dd>{r.employeeName ?? `#${r.employeeId}`}</dd>
                  </div>
                  {r.locationName && (
                    <div>
                      <dt>{t('schedules.location')}</dt>
                      <dd>
                        {r.locationName}
                        {r.locationOverlap
                          ? ` · ${t('cameramanReservations.locationOverlapBadge')}`
                          : ''}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt>{t('schedules.status')}</dt>
                    <dd>
                      {r.isAssigned
                        ? t('cameramanReservations.assigned')
                        : t('cameramanReservations.available')}
                    </dd>
                  </div>
                  {r.isAssigned && r.assignedScheduleEntryId != null && (
                    <div className="mobile-data-card-span">
                      <dt>{t('schedules.program')}</dt>
                      <dd>
                        {r.assignedProgramTitle ?? `#${r.assignedScheduleEntryId}`}
                      </dd>
                    </div>
                  )}
                </dl>
                {isAdmin && (
                  <div className="mobile-data-card-actions">
                    <button
                      type="button"
                      className="app-button app-button--secondary"
                      onClick={() => {
                        setEditingReservation(r)
                        setShowReservationForm(true)
                      }}
                    >
                      {t('cameramanReservations.edit')}
                    </button>
                    <button
                      type="button"
                      className="app-button app-button--secondary"
                      onClick={() => {
                        setCancelReason('')
                        setReservationToCancel(r)
                      }}
                    >
                      {t('cameramanReservations.cancel')}
                    </button>
                  </div>
                )}
              </article>
            ))}
          </>
        )}
      </div>

      <div className="surface-card table-scroll desktop-table-wrap">
        <table className="data-table schedule-data-table">
          <colgroup>
            <col className="schedule-col-program" />
            <col className="schedule-col-location" />
            <col className="schedule-col-time" />
            <col className="schedule-col-team" />
            <col className="schedule-col-status" />
            <col className="schedule-col-actions" />
          </colgroup>
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                <button type="button" className="table-sort-trigger" onClick={() => { setTableSortDesc((v) => tableSort === 'program' ? !v : false); setTableSort('program') }}>{t('schedules.contentProgram')} {tableSort === 'program' ? (tableSortDesc ? '↓' : '↑') : '↕'}</button>
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                <button type="button" className="table-sort-trigger" onClick={() => { setTableSortDesc((v) => tableSort === 'location' ? !v : false); setTableSort('location') }}>{t('schedules.location')} {tableSort === 'location' ? (tableSortDesc ? '↓' : '↑') : '↕'}</button>
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                <button type="button" className="table-sort-trigger" onClick={() => { setTableSortDesc((v) => tableSort === 'time' ? !v : false); setTableSort('time') }}>{t('schedules.time')} {tableSort === 'time' ? (tableSortDesc ? '↓' : '↑') : '↕'}</button>
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('schedules.productionTeam')}
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                <button type="button" className="table-sort-trigger" onClick={() => { setTableSortDesc((v) => tableSort === 'status' ? !v : false); setTableSort('status') }}>{t('schedules.status')} {tableSort === 'status' ? (tableSortDesc ? '↓' : '↑') : '↕'}</button>
              </th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">
                {t('common.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : filteredSchedules.length === 0 && reservations.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
                    <span>{t('schedules.noSchedules')}</span>
                  </div>
                </td>
              </tr>
            ) : (
              <>
              {pageSchedules.map((s, idx) => (
                <tr key={s.id} className="border-b border-gray-100">
                  <td className="schedule-program-cell">
                    <div className="schedule-program-heading"><span className="schedule-row-number">{(tablePage - 1) * tablePageSize + idx + 1}</span><span className="schedule-program-name">{s.isReserve ? `(${t('schedules.reserve')}) ` : ''}{s.programTitle ?? `#${s.programId}`}</span></div>
                    {s.workContent && (
                      <div className="schedule-program-detail">
                        {s.workContent}
                      </div>
                    )}
                    <div className="schedule-prepared-by"><span>{t('schedules.preparedBy')}</span><strong>{s.preparedBy ?? '—'}</strong></div>
                  </td>
                  <td className="schedule-table-location">
                    {s.locationName ?? `#${s.locationId}`}
                  </td>
                  <td className="schedule-table-time">
                    {ethiopianRange(
                      s.startTime,
                      s.endTime,
                      timePeriodLabels,
                    )}
                  </td>
                  <td className="schedule-table-crew">
                    <div className="schedule-crew-list">
                      <div><span>{t('schedules.reporter')}</span><strong>{reporterNames(s) || '—'}</strong></div>
                      <div><span>{t('schedules.cameraman')}</span><strong>{cameramanNames(s) || '—'}</strong></div>
                      <div><span>{t('schedules.director')}</span><strong>{directorNames(s) || '—'}</strong></div>
                    </div>
                  </td>
                  <td className="schedule-status-cell">
                    <span
                      className={`status-pill ${getStatusPillClass(s)}`}
                    >
                      {s.isReserve ? t('schedules.reserve') : (statusKey[s.status] ? t(statusKey[s.status]) : s.status)}
                    </span>
                    {s.statusComment && (
                      <div className="schedule-status-comment">
                        {s.statusComment}
                      </div>
                    )}
                  </td>
                  <td className="schedule-actions-cell">
                    {renderActions(s)}
                  </td>
                </tr>
              ))}
              {reservations.map((r, idx) => (
                <tr key={`res-${r.id}`} className="schedule-reserve-row">
                  <td className="schedule-program-cell">
                    <div className="schedule-program-heading">
                      <span className="schedule-row-number">
                        {(tablePage - 1) * tablePageSize + pageSchedules.length + idx + 1}
                      </span>
                      <span className="schedule-program-name">
                        {t('cameramanReservations.standby')}
                        {` (${t('schedules.cameraman')})`}
                      </span>
                    </div>
                    {r.notes && (
                      <div className="schedule-program-detail">{r.notes}</div>
                    )}
                    {r.createdBy && (
                      <div className="schedule-prepared-by">
                        <span>
                          {t('cameramanReservations.reservedBy', { name: r.createdBy })}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="schedule-table-location">
                    {r.locationName ?? '—'}
                    {r.locationName && r.locationOverlap && (
                      <span
                        className="schedule-program-detail"
                        title={r.locationOverlapDetail ?? undefined}
                      >
                        {t('cameramanReservations.locationOverlapBadge')}
                      </span>
                    )}
                  </td>
                  <td className="schedule-table-time">
                    {r.isWholeDay
                      ? t('cameramanReservations.wholeDay')
                      : ethiopianRange(r.startTime, r.endTime, timePeriodLabels)}
                  </td>
                  <td className="schedule-table-crew">
                    <div className="schedule-crew-list">
                      <div><span>{t('schedules.reporter')}</span><strong>—</strong></div>
                      <div>
                        <span>{t('schedules.cameraman')}</span>
                        <strong>{r.employeeName ?? `#${r.employeeId}`}</strong>
                      </div>
                      <div><span>{t('schedules.director')}</span><strong>—</strong></div>
                    </div>
                  </td>
                  <td className="schedule-status-cell">
                    <span
                      className={`status-pill ${
                        r.isAssigned
                          ? 'status-pill--pending'
                          : 'status-pill--approved'
                      }`}
                    >
                      {r.isAssigned
                        ? t('cameramanReservations.assigned')
                        : t('cameramanReservations.available')}
                    </span>
                    {r.isAssigned && r.assignedScheduleEntryId != null && (
                      <div className="schedule-status-comment">
                        {t('cameramanReservations.assignedTo', {
                          name:
                            r.assignedProgramTitle ??
                            `#${r.assignedScheduleEntryId}`,
                        })}
                      </div>
                    )}
                  </td>
                  <td className="schedule-actions-cell">
                    {isAdmin ? (
                      <div className="schedule-reserve-actions">
                        <button
                          type="button"
                          className="app-button app-button--secondary"
                          onClick={() => {
                            setEditingReservation(r)
                            setShowReservationForm(true)
                          }}
                        >
                          {t('cameramanReservations.edit')}
                        </button>
                        <button
                          type="button"
                          className="app-button app-button--secondary"
                          onClick={() => {
                            setCancelReason('')
                            setReservationToCancel(r)
                          }}
                        >
                          {t('cameramanReservations.cancel')}
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
              </>
            )}
          </tbody>
        </table>
      </div>
      <TablePagination page={tablePage} pageSize={tablePageSize} total={filteredSchedules.length} onPageChange={setTablePage} />

      {viewing && (
        <ScheduleDetailsModal
          schedule={viewing}
          onClose={() => setViewing(null)}
        />
      )}

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        action={confirmDialog.action}
        itemName={confirmDialog.targetName}
        onCancel={() => setConfirmDialog({ isOpen: false, action: 'delete', targetId: null, targetName: '' })}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
