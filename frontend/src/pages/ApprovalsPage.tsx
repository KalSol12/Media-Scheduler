import { Fragment, useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  createApproval,
  createSchedulePersonnel,
  deleteSchedulePersonnel,
  getEmployees,
  getRoleAssignments,
  getSchedules,
} from '../api/client'
import {
  ApprovalsFilterIcon,
  FilterDropdown,
  MultiSelectDropdown,
} from '../components/schedulePickers'
import { directorNames, cameramanNames, reporterNames } from '../utils/personnel'
import {
  ecLabel,
  ecWeekdayIndex,
  ethiopianRange,
  scheduleEcDate,
  sameEcDay,
  type EcDate,
  type EcTimePeriodLabels,
} from '../utils/ethiopian'
import EcDateFilter from '../components/EcDateFilter'
import { TablePagination, TableSearch } from '../components/TableControls'
import {
  ApprovalDecision,
  PersonnelRole,
  ScheduleStatus,
  type Employee,
  type EmployeeRoleAssignment,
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

const decisionKey: Record<number, string> = {
  [ApprovalDecision.Approved]: 'status.approved',
  [ApprovalDecision.Rejected]: 'status.rejected',
  [ApprovalDecision.ChangesRequested]: 'status.changesRequested',
}

function ApprovalDecisionMenu({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const options = [
    { value: String(ApprovalDecision.Approved), label: t('schedules.approve') },
    { value: String(ApprovalDecision.Rejected), label: t('schedules.reject') },
    { value: String(ApprovalDecision.ChangesRequested), label: t('approvals.requestChanges') },
  ]
  const selected = options.find((option) => option.value === value)

  useEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const width = Math.max(190, rect.width)
      const top = rect.bottom + 4 + 150 > window.innerHeight && rect.top > 160 ? rect.top - 154 : rect.bottom + 4
      setPosition({ top: Math.max(8, Math.min(top, window.innerHeight - 150)), left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)), width })
    }
    updatePosition()
    const frame = window.requestAnimationFrame(updatePosition)
    const outside = (event: MouseEvent) => {
      const target = event.target as Node
      if (!wrapRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', escape)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  return <div className="approval-decision-menu-wrap" ref={wrapRef}>
    <button ref={triggerRef} type="button" className={`row-actions-trigger approval-decision-trigger ${open ? 'is-open' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
      <span>{selected?.label ?? t('approvals.decisionPlaceholder')}</span>
      <svg className={`row-actions-chevron ${open ? 'is-open' : ''}`} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && createPortal(<div ref={menuRef} className="row-actions-menu approval-decision-menu" role="menu" style={position ?? { top: -10000, left: -10000 }}>
      {options.map((option) => <button key={option.value} type="button" role="menuitemradio" aria-checked={value === option.value} className={value === option.value ? 'is-selected' : ''} onClick={() => { onChange(option.value); setOpen(false) }}>{option.label}</button>)}
    </div>, document.body)}
  </div>
}

export default function ApprovalsPage() {
  const { t } = useTranslation()
  const timePeriodLabels: EcTimePeriodLabels = {
    day: t('timePeriods.day'),
    night: t('timePeriods.night'),
  }
  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]
  const monthNames = t('calendar.months', {
    returnObjects: true,
  }) as string[]
  const [pending, setPending] = useState<DailyScheduleEntryDto[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [roleAssignments, setRoleAssignments] = useState<
    EmployeeRoleAssignment[]
  >([])
  const [loading, setLoading] = useState(true)
  const refreshSequence = useRef(0)
  const inFlightAssignments = useRef(new Set<string>())
  const [error, setError] = useState<string | null>(null)
  const [decisions, setDecisions] = useState<
    Record<number, { decision: string; comments: string }>
  >({})
  const [savingId, setSavingId] = useState<number | null>(null)
  // Admin crew assignment: per-schedule selected employee ids, per role
  const [camSelections, setCamSelections] = useState<
    Record<number, string[]>
  >({})
  const [dirSelections, setDirSelections] = useState<
    Record<number, string[]>
  >({})
  const [assigningKeys, setAssigningKeys] = useState<Record<string, boolean>>(
    {},
  )
  const [dateFilter, setDateFilter] = useState<EcDate | null>(null)
  const [approvalSearch, setApprovalSearch] = useState('')
  const [approvalPage, setApprovalPage] = useState(1)
  const approvalPageSize = 10
  const [view, setView] = useState<'pending' | 'decided'>('pending')
  const [assignErrors, setAssignErrors] = useState<Record<string, string>>(
    {},
  )

  const refresh = useCallback(async (silent = false) => {
    const requestSequence = ++refreshSequence.current
    if (!silent) setLoading(true)
    try {
      const [all, e, ra] = await Promise.all([
        getSchedules(),
        getEmployees(),
        getRoleAssignments(),
      ])
      if (requestSequence !== refreshSequence.current) return
      // Show the full submission history (everything except drafts),
      // grouped by date — pending rows stay actionable, decided rows
      // are shown read-only so approved/rejected items don't vanish.
      const pend = all.filter((s) => s.status !== ScheduleStatus.Draft)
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
      setDirSelections(
        Object.fromEntries(
          pend.map((s) => [
            s.id,
            s.personnel
              .filter((p) => p.role === PersonnelRole.Director)
              .map((p) => String(p.employeeId)),
          ]),
        ),
      )
    } catch (err) {
      if (requestSequence === refreshSequence.current) {
        setError(err instanceof Error ? err.message : 'Failed to load')
      }
    } finally {
      if (!silent && requestSequence === refreshSequence.current) {
        setLoading(false)
      }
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

  const viewItems = pending.filter((s) =>
    view === 'pending'
      ? s.status === ScheduleStatus.Pending
      : s.status !== ScheduleStatus.Pending,
  )
  const visiblePending = viewItems.filter(
    (s) => !dateFilter || sameEcDay(s.startTime, dateFilter, s.ethiopianDate),
  ).filter((s) => {
    const query = approvalSearch.trim().toLocaleLowerCase()
    return !query || [s.programTitle, s.locationName, s.workContent, reporterNames(s), cameramanNames(s), directorNames(s), s.preparedBy].join(' ').toLocaleLowerCase().includes(query)
  })

  // Group pending entries by Ethiopian calendar date (the "date bag"),
  // sorted chronologically.
  const approvalGroups = (() => {
    const sorted = [...visiblePending].sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    )
    const groups: { key: string; ec: EcDate; items: DailyScheduleEntryDto[] }[] =
      []
    for (const s of sorted) {
      const ec = scheduleEcDate(s.startTime, s.ethiopianDate)
      const key = `${ec.year}-${ec.month}-${ec.day}`
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.items.push(s)
      else groups.push({ key, ec, items: [s] })
    }
    return groups
  })()
  const pageGroups = approvalGroups.slice((approvalPage - 1) * approvalPageSize, approvalPage * approvalPageSize)

  // Employees eligible to be assigned to each crew role
  const eligibleForRole = (role: PersonnelRole) =>
    employees.filter(
      (e) =>
        e.isActive &&
        roleAssignments.some(
          (r) =>
            r.employeeId === e.id &&
            r.role === role &&
            r.isActive,
        ),
    )
  const eligibleCameramen = eligibleForRole(PersonnelRole.Cameraman)
  const eligibleDirectors = eligibleForRole(PersonnelRole.Director)

  // Diff-sync the selected crew set for one role against the schedule's
  // personnel rows
  const saveCrew = async (
    s: DailyScheduleEntryDto,
    role: PersonnelRole,
    desired: string[],
  ) => {
    const errKey = `${s.id}:${role}`
    if (inFlightAssignments.current.has(errKey)) return
    inFlightAssignments.current.add(errKey)
    setAssigningKeys((prev) => ({ ...prev, [errKey]: true }))
    setAssignErrors((prev) => ({ ...prev, [errKey]: '' }))
    try {
      const currentSchedule =
        pending.find((entry) => entry.id === s.id) ?? s
      const current = currentSchedule.personnel.filter((p) => p.role === role)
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
            r.role === role &&
            r.isActive,
        )
        if (!ra) {
          throw new Error(
            role === PersonnelRole.Director
              ? t('approvals.noActiveDirectorRole')
              : t('approvals.noActiveCameramanRole'),
          )
        }
        await createSchedulePersonnel({
          scheduleId: s.id,
          employeeRoleAssignmentId: ra.id,
        })
      }
      await refresh(true)
    } catch (err) {
      setAssignErrors((prev) => ({
        ...prev,
        [errKey]: err instanceof Error ? err.message : 'Assignment failed',
      }))
      await refresh(true)
    } finally {
      inFlightAssignments.current.delete(errKey)
      setAssigningKeys((prev) => ({ ...prev, [errKey]: false }))
    }
  }

  const updateCrewOptimistically = (
    schedule: DailyScheduleEntryDto,
    role: PersonnelRole,
    desired: string[],
  ) => {
    const desiredIds = new Set(desired.map(Number))
    setPending((current) =>
      current.map((entry) => {
        if (entry.id !== schedule.id) return entry
        const rolePersonnel = entry.personnel.filter(
          (personnel) => personnel.role === role,
        )
        const keptPersonnel = entry.personnel.filter(
          (personnel) =>
            personnel.role !== role || desiredIds.has(personnel.employeeId),
        )
        const currentIds = new Set(
          rolePersonnel.map((personnel) => personnel.employeeId),
        )
        const additions = desired
          .map(Number)
          .filter((employeeId) => !currentIds.has(employeeId))
          .flatMap((employeeId) => {
            const assignment = roleAssignments.find(
              (item) =>
                item.employeeId === employeeId &&
                item.role === role &&
                item.isActive,
            )
            const employee = employees.find((item) => item.id === employeeId)
            if (!assignment || !employee) return []
            return [{
              id: -assignment.id,
              scheduleId: entry.id,
              employeeRoleAssignmentId: assignment.id,
              employeeId,
              role,
              employeeName: employee.fullName,
            }]
          })
        return { ...entry, personnel: [...keptPersonnel, ...additions] }
      }),
    )
  }

  const roleConfig: Record<
    PersonnelRole,
    {
      selections: Record<number, string[]>
      setSelections: Dispatch<
        SetStateAction<Record<number, string[]>>
      >
      eligible: Employee[]
      placeholder: string
      emptyText: string
      label: string
    }
  > = {
    [PersonnelRole.Cameraman]: {
      selections: camSelections,
      setSelections: setCamSelections,
      eligible: eligibleCameramen,
      placeholder:
        eligibleCameramen.length === 0
          ? t('approvals.noCameramenAvailable')
          : t('approvals.selectCameraman'),
      emptyText: t('approvals.noCameramenAvailable'),
      label: t('approvals.assignCameramen'),
    },
    [PersonnelRole.Director]: {
      selections: dirSelections,
      setSelections: setDirSelections,
      eligible: eligibleDirectors,
      placeholder:
        eligibleDirectors.length === 0
          ? t('approvals.noDirectorsAvailable')
          : t('approvals.selectDirector'),
      emptyText: t('approvals.noDirectorsAvailable'),
      label: t('approvals.assignDirectors'),
    },
    [PersonnelRole.Reporter]: {
      selections: {},
      setSelections: () => {},
      eligible: [],
      placeholder: '',
      emptyText: '',
      label: '',
    },
  }

  const renderCrewAssignment = (
    s: DailyScheduleEntryDto,
    role: PersonnelRole,
    isPending: boolean,
  ) => {
    const cfg = roleConfig[role]
    const errKey = `${s.id}:${role}`
    return isPending ? (
      <div className="approval-assignment-wrap">
        <MultiSelectDropdown
          employees={cfg.eligible}
          selected={cfg.selections[s.id] ?? []}
          disabled={Boolean(assigningKeys[errKey])}
          placeholder={cfg.placeholder}
          emptyText={cfg.emptyText}
          clearLabel={t('approvals.clearSelection')}
          onChange={(v) => {
            cfg.setSelections((current) => ({ ...current, [s.id]: v }))
            updateCrewOptimistically(s, role, v)
            void saveCrew(s, role, v)
          }}
        />
        {assigningKeys[errKey] && (
          <span className="text-xs text-slate-400">
            {t('common.saving')}
          </span>
        )}
        {assignErrors[errKey] && (
          <span className="text-xs text-red-600">
            {assignErrors[errKey]}
          </span>
        )}
      </div>
    ) : (
      <span className="text-slate-300">—</span>
    )
  }

  const renderDecisionControl = (
    s: DailyScheduleEntryDto,
    isPending: boolean,
    d: { decision: string; comments: string },
  ) =>
    isPending ? (
      <div className="approval-decision-controls">
        <div className="approval-decision-row">
          <ApprovalDecisionMenu
            value={d.decision}
            onChange={(decision) => setDecisions({ ...decisions, [s.id]: { ...d, decision } })}
          />
          <button
            onClick={() => decide(s.id)}
            disabled={savingId === s.id}
            className="app-button app-button--primary app-button--small approval-decision-save"
            aria-label={t('common.save')}
            title={t('common.save')}
          >
            {savingId === s.id ? '…' : <><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 10.5 8 14l8-8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg><span className="sr-only">{t('common.save')}</span></>}
          </button>
        </div>
        <input
          type="text"
          aria-label={t('approvals.commentsPlaceholder')}
          title={t('approvals.commentsRequired')}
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
    ) : (
      <div className="approval-decision-readonly">
        <span
          className={`status-pill ${statusStyle[s.status] ?? 'status-pill--draft'}`}
        >
          {statusKey[s.status]
            ? t(statusKey[s.status])
            : s.status}
        </span>
        {s.approval && (
          <div className="text-xs text-slate-500 mt-1">
            {decisionKey[s.approval.decision]
              ? t(decisionKey[s.approval.decision])
              : ''}
            {s.approval.decidedAt &&
              ` · ${new Date(s.approval.decidedAt).toLocaleDateString()}`}
          </div>
        )}
        {s.approval?.comments && (
          <div className="text-xs text-slate-400 mt-0.5 max-w-[220px]">
            {s.approval.comments}
          </div>
        )}
      </div>
    )

  return (
    <div className="page-stack approvals-page">
      <div className="page-heading">
        <div className="page-heading-copy">
          <p className="page-eyebrow">{t('nav.management')}</p>
          <h1>{t('pages.approvals')}</h1>
          <p className="page-subtitle">
            {view === 'pending'
              ? t('approvals.pendingCount', {
                  count: pending.filter(
                    (s) => s.status === ScheduleStatus.Pending,
                  ).length,
                })
              : t('approvals.decidedCount', {
                  count: pending.filter(
                    (s) => s.status !== ScheduleStatus.Pending,
                  ).length,
                })}
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="app-alert app-alert--error whitespace-pre-line">
          {error}
        </div>
      )}

      <div className="filter-toolbar schedule-filters approvals-filters">
        <FilterDropdown
          label={t('nav.approvals')}
          icon={<ApprovalsFilterIcon />}
          value={view}
          options={[
            { value: 'pending', label: t('approvals.waitingTab') },
            { value: 'decided', label: t('approvals.approvedTab') },
          ]}
          showPrefix={false}
          onChange={(next) => { setView(next === 'decided' ? 'decided' : 'pending'); setApprovalPage(1) }}
        />
        <EcDateFilter value={dateFilter} onChange={(value) => { setDateFilter(value); setApprovalPage(1) }} />
      </div>
<div className="table-toolbar"><TableSearch value={approvalSearch} onChange={(value) => { setApprovalSearch(value); setApprovalPage(1) }} /></div>

      <div className="mobile-card-list">
        {loading ? (
          <div className="surface-card mobile-card-empty">{t('common.loading')}</div>
        ) : visiblePending.length === 0 ? (
          <div className="surface-card mobile-card-empty">
            <div className="table-empty-state" role="status">
              <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
              <span>
                {view === 'pending'
                  ? t('approvals.noPending')
                  : t('approvals.noDecided')}
              </span>
            </div>
          </div>
        ) : (
          pageGroups.map((g) => (
            <section key={`mob-${g.key}`} className="mobile-approval-group">
              <div className="mobile-approval-group-title">
                <span>{weekdaysFull[ecWeekdayIndex(g.ec)]}, {ecLabel(g.ec, monthNames)}</span>
                <span className="mobile-approval-group-count">({g.items.length})</span>
              </div>
              <div className="mobile-card-list">
                {g.items.map((s) => {
                  const reporters = reporterNames(s)
                  const cameramen = cameramanNames(s)
                  const directors = directorNames(s)
                  const d = decisions[s.id] ?? { decision: '', comments: '' }
                  const isPending = s.status === ScheduleStatus.Pending
                  return (
                    <article key={s.id} className="surface-card mobile-data-card">
                      <div className="mobile-data-card-head">
                        <div className="mobile-data-card-title">
                          <h3>{s.programTitle ?? `#${s.programId}`}</h3>
                          {s.workContent && <p>{s.workContent}</p>}
                        </div>
                        <span className="mobile-data-card-time">
                          {ethiopianRange(
                            s.startTime,
                            s.endTime,
                            timePeriodLabels,
                          )}
                        </span>
                      </div>
                      <dl className="mobile-data-card-grid">
                        <div>
                          <dt>{t('schedules.location')}</dt>
                          <dd>{s.locationName ?? `#${s.locationId}`}</dd>
                        </div>
                        <div>
                          <dt>{t('schedules.preparedBy')}</dt>
                          <dd>{s.preparedBy ?? '—'}</dd>
                        </div>
                        <div>
                          <dt>{t('schedules.reporter')}</dt>
                          <dd>{reporters || '—'}</dd>
                        </div>
                        <div>
                          <dt>{t('schedules.cameraman')}</dt>
                          <dd>{cameramen || '—'}</dd>
                        </div>
                        <div>
                          <dt>{t('schedules.director')}</dt>
                          <dd>{directors || '—'}</dd>
                        </div>
                      </dl>
                      {isPending && (
                        <>
                          <div className="mobile-approval-section">
                            <span className="mobile-approval-label">{t('approvals.assignCameramen')}</span>
                            {renderCrewAssignment(s, PersonnelRole.Cameraman, true)}
                          </div>
                          <div className="mobile-approval-section">
                            <span className="mobile-approval-label">{t('approvals.assignDirectors')}</span>
                            {renderCrewAssignment(s, PersonnelRole.Director, true)}
                          </div>
                        </>
                      )}
                      <div className="mobile-approval-section">
                        <span className="mobile-approval-label">{t('approvals.decision')}</span>
                        {renderDecisionControl(s, isPending, d)}
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))
        )}
      </div>

      <div className="surface-card table-scroll desktop-table-wrap">
        <table className="data-table approvals-table">
          <colgroup>
            <col className="approval-col-program" />
            <col className="approval-col-location" />
            <col className="approval-col-time" />
            <col className="approval-col-team" />
            <col className="approval-col-assign" />
            <col className="approval-col-assign" />
            <col className="approval-col-decision" />
          </colgroup>
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.program')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.location')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.time')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.productionTeam')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('approvals.assignCameramen')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('approvals.assignDirectors')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('approvals.decision')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : visiblePending.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <div className="table-empty-state" role="status">
                    <span className="table-empty-mark" aria-hidden="true"><img src="/mk-logo.png" alt="" /></span>
                    <span>
                      {view === 'pending'
                        ? t('approvals.noPending')
                        : t('approvals.noDecided')}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              pageGroups.map((g) => (
                <Fragment key={g.key}>
                  <tr className="bg-slate-100">
                    <td
                      colSpan={7}
                      className="px-3 py-1.5 text-xs font-semibold text-slate-600"
                    >
                      {weekdaysFull[ecWeekdayIndex(g.ec)]}, {ecLabel(g.ec, monthNames)}
                      <span className="ml-2 font-normal text-slate-400">
                        ({g.items.length})
                      </span>
                    </td>
                  </tr>
                  {g.items.map((s, idx) => {
                const reporters = reporterNames(s)
                const cameramen = cameramanNames(s)
                const directors = directorNames(s)
                const d = decisions[s.id] ?? { decision: '', comments: '' }
                const isPending = s.status === ScheduleStatus.Pending
                return (
                  <tr key={s.id} className="border-b border-gray-100 align-top">
                    <td className="approval-program-cell">
                      <div className="approval-program-heading"><span className="approval-row-number">{idx + 1}</span><strong>{s.programTitle ?? `#${s.programId}`}</strong></div>
                      <div className="approval-work-content">{s.workContent ?? '—'}</div>
                      <div className="approval-prepared-by"><span>{t('schedules.preparedBy')}</span><strong>{s.preparedBy ?? '—'}</strong></div>
                    </td>
                    <td className="approval-location-cell">
                      {s.locationName ?? `#${s.locationId}`}
                    </td>
                    <td className="approval-time-cell">
                      {(() => {
                        const ec = scheduleEcDate(s.startTime, s.ethiopianDate)
                        return (
                          <>
                            <div className="approval-time-date">
                              {weekdaysFull[ecWeekdayIndex(ec)]},{' '}
                              {ecLabel(ec, monthNames)}
                            </div>
                            {ethiopianRange(
                              s.startTime,
                              s.endTime,
                              timePeriodLabels,
                            )}
                          </>
                        )
                      })()}
                    </td>
                    <td className="approval-team-cell">
                      <div className="approval-team-list">
                        <div><span>{t('schedules.reporter')}</span><strong>{reporters || '—'}</strong></div>
                        <div><span>{t('schedules.cameraman')}</span><strong>{cameramen || '—'}</strong></div>
                        <div><span>{t('schedules.director')}</span><strong>{directors || '—'}</strong></div>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      {renderCrewAssignment(s, PersonnelRole.Cameraman, isPending)}
                    </td>
                    <td className="px-3 py-2">
                      {renderCrewAssignment(s, PersonnelRole.Director, isPending)}
                    </td>
                    <td className="px-3 py-2">
                      {renderDecisionControl(s, isPending, d)}
                    </td>
                  </tr>
                )
                  })}
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
      <TablePagination page={approvalPage} pageSize={approvalPageSize} total={approvalGroups.length} onPageChange={setApprovalPage} />
    </div>
  )
}
