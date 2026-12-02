import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createApproval,
  createSchedulePersonnel,
  deleteSchedulePersonnel,
  getEmployees,
  getRoleAssignments,
  getSchedules,
} from '../api/client'
import { PersonnelPicker } from '../components/schedulePickers'
import { cameramanNames, reporterNames } from '../utils/personnel'
import {
  ethiopianDateLong,
  ethiopianRange,
  localWeekdayIndex,
} from '../utils/ethiopian'
import {
  ApprovalDecision,
  PersonnelRole,
  ScheduleStatus,
  type Employee,
  type EmployeeRoleAssignment,
  type DailyScheduleEntryDto,
} from '../api/types'

export default function ApprovalsPage() {
  const { t } = useTranslation()
  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]
  const [pending, setPending] = useState<DailyScheduleEntryDto[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [roleAssignments, setRoleAssignments] = useState<
    EmployeeRoleAssignment[]
  >([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [decisions, setDecisions] = useState<
    Record<number, { decision: string; comments: string }>
  >({})
  const [savingId, setSavingId] = useState<number | null>(null)
  // Admin cameraman assignment: per-schedule selected employee ids
  const [camSelections, setCamSelections] = useState<
    Record<number, string[]>
  >({})
  const [assigningId, setAssigningId] = useState<number | null>(null)
  const [assignErrors, setAssignErrors] = useState<Record<number, string>>(
    {},
  )

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [all, e, ra] = await Promise.all([
        getSchedules(),
        getEmployees(),
        getRoleAssignments(),
      ])
      const pend = all.filter((s) => s.status === ScheduleStatus.Pending)
      setPending(pend)
      setEmployees(e)
      setRoleAssignments(ra)
      setCamSelections(
        Object.fromEntries(
          pend.map((s) => [
            s.id,
            s.personnel
              .filter((p) => p.role === PersonnelRole.Cameraman)
              .map((p) => String(p.employeeId)),
          ]),
        ),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const decide = async (scheduleId: number) => {
    const d = decisions[scheduleId] ?? { decision: '', comments: '' }
    if (!d.decision) {
      setError(t('approvals.chooseFirst'))
      return
    }
    const decision = Number(d.decision)
    if (
      (decision === ApprovalDecision.Rejected ||
        decision === ApprovalDecision.ChangesRequested) &&
      !d.comments.trim()
    ) {
      setError(t('approvals.commentsRequired'))
      return
    }
    setSavingId(scheduleId)
    setError(null)
    try {
      await createApproval({
        scheduleId,
        decision: Number(d.decision),
        comments: d.comments,
        decidedAt: new Date().toISOString(),
      })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed')
    } finally {
      setSavingId(null)
    }
  }

  // Employees eligible to be assigned as cameramen
  const eligibleCameramen = employees.filter(
    (e) =>
      e.isActive &&
      roleAssignments.some(
        (r) =>
          r.employeeId === e.id &&
          r.role === PersonnelRole.Cameraman &&
          r.isActive,
      ),
  )

  // Diff-sync the selected cameramen set against the schedule's personnel
  const saveCameramen = async (s: DailyScheduleEntryDto) => {
    const desired = camSelections[s.id] ?? []
    setAssigningId(s.id)
    setAssignErrors((prev) => ({ ...prev, [s.id]: '' }))
    try {
      const current = s.personnel.filter(
        (p) => p.role === PersonnelRole.Cameraman,
      )
      const desiredIds = new Set(desired.map(Number))
      const currentIds = new Set(current.map((p) => p.employeeId))

      for (const p of current) {
        if (!desiredIds.has(p.employeeId)) {
          await deleteSchedulePersonnel(p.id)
        }
      }
      for (const empIdStr of desired) {
        const empId = Number(empIdStr)
        if (currentIds.has(empId)) continue
        const ra = roleAssignments.find(
          (r) =>
            r.employeeId === empId &&
            r.role === PersonnelRole.Cameraman &&
            r.isActive,
        )
        if (!ra) {
          setAssignErrors((prev) => ({
            ...prev,
            [s.id]: t('approvals.noActiveCameramanRole'),
          }))
          return
        }
        await createSchedulePersonnel({
          scheduleId: s.id,
          employeeRoleAssignmentId: ra.id,
        })
      }
      await refresh()
    } catch (err) {
      setAssignErrors((prev) => ({
        ...prev,
        [s.id]: err instanceof Error ? err.message : 'Assignment failed',
      }))
    } finally {
      setAssigningId(null)
    }
  }

  return (
    <div className="page-stack approvals-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <p className="page-eyebrow">{t('nav.management')}</p>
          <h1>{t('pages.approvals')}</h1>
          <p className="page-subtitle">{t('approvals.pendingCount', { count: pending.length })}</p>
        </div>
      </div>

      {error && (
        <div role="alert" className="app-alert app-alert--error whitespace-pre-line">
          {error}
        </div>
      )}

      <div className="surface-card table-scroll">
        <table className="data-table approvals-table">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-600">#</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.program')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.workContent')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.location')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.time')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.reporter')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.cameraman')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('approvals.assignCameramen')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.preparedBy')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('approvals.decision')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : pending.length === 0 ? (
              <tr>
                <td colSpan={10}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true">MS</span>
                    <span>{t('approvals.noPending')}</span>
                  </div>
                </td>
              </tr>
            ) : (
              pending.map((s, idx) => {
                const reporters = reporterNames(s)
                const cameramen = cameramanNames(s)
                const d = decisions[s.id] ?? { decision: '', comments: '' }
                const scheduleLabel = s.programTitle || `#${s.programId}`
                return (
                  <tr key={s.id} className="border-b border-gray-100 align-top">
                    <td className="px-3 py-2 text-slate-800">{idx + 1}</td>
                    <td className="px-3 py-2 text-slate-800">
                      {s.programTitle ?? `#${s.programId}`}
                    </td>
                    <td className="px-3 py-2 text-slate-800">
                      {s.workContent ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-800">
                      {s.locationName ?? `#${s.locationId}`}
                    </td>
                    <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                      {(() => {
                        const d = new Date(s.startTime)
                        return (
                          <>
                            <div className="text-xs text-slate-500">
                              {weekdaysFull[localWeekdayIndex(d)]},{' '}
                              {ethiopianDateLong(d)}
                            </div>
                            {ethiopianRange(s.startTime, s.endTime)}
                          </>
                        )
                      })()}
                    </td>
                    <td className="px-3 py-2 text-slate-800">
                      {reporters || '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-800">
                      {cameramen || '—'}
                    </td>
                    <td className="px-3 py-2">
                      <div className="min-w-[180px]">
                        <PersonnelPicker
                          employees={eligibleCameramen}
                          selected={camSelections[s.id] ?? []}
                          onChange={(v) =>
                            setCamSelections({
                              ...camSelections,
                              [s.id]: v,
                            })
                          }
                          emptyText={t('approvals.noCameramenAvailable')}
                        />
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            onClick={() => saveCameramen(s)}
                            disabled={assigningId === s.id}
                            className="app-button app-button--primary app-button--small"
                          >
                            {assigningId === s.id
                              ? '…'
                              : t('approvals.saveCameramen')}
                          </button>
                          {assignErrors[s.id] && (
                            <span className="text-xs text-red-600">
                              {assignErrors[s.id]}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-800">
                      {s.preparedBy ?? '—'}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-col gap-2 min-w-[220px]">
                        <div className="flex gap-2">
                          <label
                            className="sr-only"
                            htmlFor={`approval-decision-${s.id}`}
                          >
                            {t('approvals.decisionForSchedule', { program: scheduleLabel })}
                          </label>
                          <select
                            id={`approval-decision-${s.id}`}
                            value={d.decision}
                            onChange={(e) =>
                              setDecisions({
                                ...decisions,
                                [s.id]: { ...d, decision: e.target.value },
                              })
                            }
                            className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm"
                          >
                            <option value="">{t('approvals.decisionPlaceholder')}</option>
                            <option value={ApprovalDecision.Approved}>
                              {t('schedules.approve')}
                            </option>
                            <option value={ApprovalDecision.Rejected}>
                              {t('schedules.reject')}
                            </option>
                            <option value={ApprovalDecision.ChangesRequested}>
                              {t('approvals.requestChanges')}
                            </option>
                          </select>
                          <button
                            onClick={() => decide(s.id)}
                            disabled={savingId === s.id}
                            className="app-button app-button--primary app-button--small"
                          >
                            {savingId === s.id ? '…' : t('common.save')}
                          </button>
                        </div>
                        <label
                          className="sr-only"
                          htmlFor={`approval-comments-${s.id}`}
                        >
                          {t('approvals.commentsForSchedule', { program: scheduleLabel })}
                        </label>
                        <input
                          id={`approval-comments-${s.id}`}
                          type="text"
                          placeholder={t('approvals.commentsPlaceholder')}
                          value={d.comments}
                          onChange={(e) =>
                            setDecisions({
                              ...decisions,
                              [s.id]: { ...d, comments: e.target.value },
                            })
                          }
                          className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm"
                        />
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
