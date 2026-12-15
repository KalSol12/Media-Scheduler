import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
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
  ethiopianToday,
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

function CrewAssignMenu({
  roles,
}: {
  roles: {
    role: PersonnelRole
    label: string
    employees: Employee[]
    selected: string[]
    saving: boolean
    error: string
    placeholder: string
    emptyText: string
    clearLabel: string
    onChange: (value: string[]) => void
  }[]
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ top: number; left: number; width: number } | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const totalSelected = roles.reduce((sum, r) => sum + r.selected.length, 0)
  const menuHeight = 104 + roles.length * 90

  useEffect(() => {
    if (!open) return
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const width = Math.min(304, window.innerWidth - 24)
      const spaceBelow = window.innerHeight - rect.bottom - 12
      const spaceAbove = rect.top - 12
      const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow
      const top = openUp ? Math.max(8, rect.top - menuHeight - 4) : rect.bottom + 4
      const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))
      setPosition({ top, left, width })
    }
    updatePosition()
    const frame = window.requestAnimationFrame(updatePosition)
    const outside = (event: MouseEvent) => {
      const target = event.target as Element | null
      // The role pickers portal their option menus to document.body;
      // clicking one must NOT count as clicking outside this card.
      if (target?.closest?.('.approval-multiselect-menu')) return
      if (!wrapRef.current?.contains(target as Node) && !menuRef.current?.contains(target as Node)) setOpen(false)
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
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, menuHeight])

  return <div className="approval-crew-wrap" ref={wrapRef}>
    <button ref={triggerRef} type="button" className={`row-actions-trigger approval-crew-trigger ${open ? 'is-open' : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
      <span>{t('approvals.assignCrew')}</span>
      {totalSelected > 0 && <span className="approval-assign-count">{totalSelected}</span>}
      <svg className={`row-actions-chevron ${open ? 'is-open' : ''}`} viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && createPortal(<div ref={menuRef} className="row-actions-menu approval-crew-menu" role="dialog" style={position ?? { top: -10000, left: -10000 }}>
      <div className="approval-crew-header">
        <span className="approval-crew-avatar" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none"><path d="M16 19v-1.6c0-1.6-1.6-2.9-3.6-2.9H7.6C5.6 14.5 4 15.8 4 17.4V19m6.2-9.4a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2Zm7.3 9.4v-1.6c0-1.3-.9-2.4-2.2-2.7M13.9 3.7a3.1 3.1 0 0 1 0 5.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <div className="approval-crew-identity">
          <h4>{t('approvals.assignCrew')}</h4>
          {totalSelected > 0 && <p>{t('approvals.selectedCount', { count: totalSelected })}</p>}
        </div>
      </div>
      {roles.map((r) => {
        return (
          <div key={r.role} className="approval-assign-block">
            <div className="approval-assign-head">
              <span className="approval-assign-label">{r.label}</span>
            </div>
            <div className="approval-assignment-wrap">
              <MultiSelectDropdown
                employees={r.employees}
                selected={r.selected}
                disabled={r.saving}
                placeholder={r.placeholder}
                emptyText={r.emptyText}
                clearLabel={r.clearLabel}
                onChange={r.onChange}
              />
              {r.saving && <span className="text-xs text-slate-400">{t('common.saving')}</span>}
              {r.error && <span className="text-xs text-red-600">{r.error}</span>}
            </div>
          </div>
        )
      })}
    </div>, document.body)}
  </div>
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
    <button ref={triggerRef} type="button" className={`row-actions-trigger approval-decision-trigger ${open ? 'is-open' : ''} ${!value ? 'is-placeholder' : ''}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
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
  const [decisions] = useState<
    Record<number, { decision: string; comments: string }>
  >({})
  const [commentTarget, setCommentTarget] = useState<{ schedule: DailyScheduleEntryDto; decision: number } | null>(null)
  const [comment, setComment] = useState('')
  // Admin crew assignment: per-schedule selected employee ids, per role
  const [camSelections, setCamSelections] = useState<
    Record<number, string[]>
  >({})
  const [dirSelections, setDirSelections] = useState<
    Record<number, string[]>
  >({})
  const [repSelections, setRepSelections] = useState<
    Record<number, string[]>
  >({})
  const [assigningKeys, setAssigningKeys] = useState<Record<string, boolean>>(
    {},
  )
  const [dateFilter, setDateFilter] = useState<EcDate | null>(null)
  const [approvalSearch, setApprovalSearch] = useState('')
  const [approvalPage, setApprovalPage] = useState(1)
  const approvalPageSize = 10
  const [view, setView] = useState<'pending' | 'decided' | 'rejected'>('pending')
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

  const todayEc = ethiopianToday()
  const isToday = useCallback(
    (s: DailyScheduleEntryDto) => {
      const ec = scheduleEcDate(s.startTime, s.ethiopianDate)
      return ec.year === todayEc.year && ec.month === todayEc.month && ec.day === todayEc.day
    },
    [todayEc.year, todayEc.month, todayEc.day],
  )

  const decide = async (
    scheduleId: number,
    decisionOverride?: string,
    commentsOverride?: string,
  ) => {
    const d = decisions[scheduleId] ?? { decision: '', comments: '' }
    const decisionStr = decisionOverride ?? d.decision
    const comments = commentsOverride ?? d.comments
    if (!decisionStr) {
      setError(t('approvals.chooseFirst'))
      return
    }
    const decision = Number(decisionStr)
    if (
      (decision === ApprovalDecision.Rejected ||
        decision === ApprovalDecision.ChangesRequested) &&
      !comments.trim()
    ) {
      setError(t('approvals.commentsRequired'))
      return
    }
    setError(null)
    try {
      await createApproval({
        scheduleId,
        decision,
        comments,
        decidedAt: new Date().toISOString(),
      })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed')
    }
  }

  const handleCommentConfirm = async () => {
    if (!commentTarget) return
    const { schedule, decision } = commentTarget
    setCommentTarget(null)
    await decide(schedule.id, String(decision), comment)
  }

  const viewItems = pending.filter((s) =>
    view === 'pending'
      ? s.status === ScheduleStatus.Pending
      : view === 'rejected'
        ? s.status === ScheduleStatus.Rejected
        : s.status !== ScheduleStatus.Pending && s.status !== ScheduleStatus.Rejected,
  )
  const visiblePending = viewItems.filter(
    (s) => !dateFilter || sameEcDay(s.startTime, dateFilter, s.ethiopianDate),
  ).filter((s) => {
    const query = approvalSearch.trim().toLocaleLowerCase()
    return !query || [s.programTitle, s.locationName, s.workContent, reporterNames(s), cameramanNames(s), directorNames(s), s.preparedBy].join(' ').toLocaleLowerCase().includes(query)
  })

  const [approvalSort, setApprovalSort] = useState('time')
  const [approvalSortDesc, setApprovalSortDesc] = useState(false)
  const approvalSortValue = (s: DailyScheduleEntryDto, key: string) =>
    key === 'program'
      ? (s.programTitle ?? '').toLocaleLowerCase()
      : key === 'location'
        ? (s.locationName ?? '').toLocaleLowerCase()
        : s.startTime

  // Group pending entries by Ethiopian calendar date (the "date bag"),
  // sorted chronologically, with rows inside each group sorted by the
  // chosen column.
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
    for (const g of groups) {
      g.items.sort(
        (a, b) =>
          approvalSortValue(a, approvalSort).localeCompare(
            approvalSortValue(b, approvalSort),
            undefined,
            { numeric: true, sensitivity: 'base' },
          ) * (approvalSortDesc ? -1 : 1),
      )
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
  const eligibleReporters = eligibleForRole(PersonnelRole.Reporter)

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
              : role === PersonnelRole.Reporter
                ? t('approvals.noActiveReporterRole')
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

  const renderCrewAssignment = (
    s: DailyScheduleEntryDto,
    isPending: boolean,
    crew: { reporters: string; cameramen: string; directors: string },
  ) => {
    if (!isPending) {
      return (
        <div className="approval-team-list">
          <div><span>{t('schedules.reporter')}</span><strong>{crew.reporters || '—'}</strong></div>
          <div><span>{t('schedules.cameraman')}</span><strong>{crew.cameramen || '—'}</strong></div>
          <div><span>{t('schedules.director')}</span><strong>{crew.directors || '—'}</strong></div>
        </div>
      )
    }
    const roles = (
      [
        [PersonnelRole.Reporter, 'schedules.reporter', eligibleReporters, repSelections, 'noReportersAvailable', 'selectReporter'] as const,
        [PersonnelRole.Cameraman, 'schedules.cameraman', eligibleCameramen, camSelections, 'noCameramenAvailable', 'selectCameraman'] as const,
        [PersonnelRole.Director, 'schedules.director', eligibleDirectors, dirSelections, 'noDirectorsAvailable', 'selectDirector'] as const,
      ]
    ).map(([role, labelKey, eligible, selections, emptyKey, placeholderKey]) => {
      const errKey = `${s.id}:${role}`
      const selected = selections[s.id] ?? []
      return {
        role,
        label: t(labelKey),
        employees: eligible,
        selected,
        saving: Boolean(assigningKeys[errKey]),
        error: assignErrors[errKey] ?? '',
        placeholder:
          eligible.length === 0
            ? t(`approvals.${emptyKey}`)
            : t(`approvals.${placeholderKey}`),
        emptyText: t(`approvals.${emptyKey}`),
        clearLabel: t('approvals.clearSelection'),
        onChange: (v: string[]) => {
          const setSelections =
            role === PersonnelRole.Reporter
              ? setRepSelections
              : role === PersonnelRole.Cameraman
                ? setCamSelections
                : setDirSelections
          setSelections((current) => ({ ...current, [s.id]: v }))
          updateCrewOptimistically(s, role, v)
          void saveCrew(s, role, v)
        },
      }
    })
    return <CrewAssignMenu roles={roles} />
  }

  const renderDecisionControl = (
    s: DailyScheduleEntryDto,
    isPending: boolean,
    d: { decision: string; comments: string },
  ) =>
    isPending ? (
      <ApprovalDecisionMenu
        value={d.decision}
        onChange={(decision) => {
          const num = Number(decision)
          // Reject / Request Changes collect their reason in the same
          // floating comment card the schedule page uses for Withdraw;
          // Approve uses the same card with an optional note.
          setComment(d.comments)
          setCommentTarget({ schedule: s, decision: num })
        }}
      />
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

      <div className="approval-stat-grid">
        {([
          {
            key: 'pending',
            label: t('status.pending'),
            count: pending.filter((s) => s.status === ScheduleStatus.Pending && isToday(s)).length,
          },
          {
            key: 'approved',
            label: t('status.approved'),
            count: pending.filter((s) => s.status === ScheduleStatus.Approved && isToday(s)).length,
          },
          {
            key: 'rejected',
            label: t('status.rejected'),
            count: pending.filter((s) => s.status === ScheduleStatus.Rejected && isToday(s)).length,
          },
        ]).map((stat) => (
          <div key={stat.key} className={`approval-stat-card approval-stat--${stat.key}`}>
            <span className="approval-stat-value">{stat.count}</span>
            <span className="approval-stat-label">{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="filter-toolbar schedule-filters approvals-filters">
        <TableSearch value={approvalSearch} onChange={(value) => { setApprovalSearch(value); setApprovalPage(1) }} />
        <FilterDropdown
          label={t('nav.approvals')}
          icon={<ApprovalsFilterIcon />}
          value={view}
          options={[
            { value: 'pending', label: t('status.pending') },
            { value: 'decided', label: t('approvals.approvedTab') },
            { value: 'rejected', label: t('status.rejected') },
          ]}
          showPrefix={false}
          onChange={(next) => { setView(next === 'decided' ? 'decided' : next === 'rejected' ? 'rejected' : 'pending'); setApprovalPage(1) }}
        />
        <EcDateFilter value={dateFilter} onChange={(value) => { setDateFilter(value); setApprovalPage(1) }} />
      </div>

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
                        <div className="mobile-approval-section">
                          <span className="mobile-approval-label">{t('approvals.assignCrew')}</span>
                          {renderCrewAssignment(s, true, { reporters, cameramen, directors })}
                        </div>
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
            <col className="approval-col-decision" />
          </colgroup>
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-slate-600"><button type="button" className="table-sort-trigger" onClick={() => { setApprovalSortDesc((v) => approvalSort === 'program' ? !v : false); setApprovalSort('program') }}>{t('schedules.program')} {approvalSort === 'program' ? (approvalSortDesc ? '↓' : '↑') : '↕'}</button></th>
              <th className="text-left px-3 py-2 font-medium text-slate-600"><button type="button" className="table-sort-trigger" onClick={() => { setApprovalSortDesc((v) => approvalSort === 'location' ? !v : false); setApprovalSort('location') }}>{t('schedules.location')} {approvalSort === 'location' ? (approvalSortDesc ? '↓' : '↑') : '↕'}</button></th>
              <th className="text-left px-3 py-2 font-medium text-slate-600"><button type="button" className="table-sort-trigger" onClick={() => { setApprovalSortDesc((v) => approvalSort === 'time' ? !v : false); setApprovalSort('time') }}>{t('schedules.time')} {approvalSort === 'time' ? (approvalSortDesc ? '↓' : '↑') : '↕'}</button></th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('schedules.productionTeam')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('approvals.assignCrew')}</th>
              <th className="text-left px-3 py-2 font-medium text-slate-600">{t('approvals.decision')}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  {t('common.loading')}
                </td>
              </tr>
            ) : visiblePending.length === 0 ? (
              <tr>
                <td colSpan={6}>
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
                      colSpan={6}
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
                      {ethiopianRange(
                        s.startTime,
                        s.endTime,
                        timePeriodLabels,
                      )}
                    </td>
                    <td className="approval-team-cell">
                      <div className="approval-team-list">
                        <div><span>{t('schedules.reporter')}</span><strong>{reporters || '—'}</strong></div>
                        <div><span>{t('schedules.cameraman')}</span><strong>{cameramen || '—'}</strong></div>
                        <div><span>{t('schedules.director')}</span><strong>{directors || '—'}</strong></div>
                      </div>
                    </td>
                    <td className="px-3 py-2 approval-assign-cell">
                      {renderCrewAssignment(s, isPending, { reporters, cameramen, directors })}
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

      {commentTarget && (
        <div className="comment-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCommentTarget(null) }}>
          <form
            className="comment-dialog surface-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="approval-comment-title"
            onSubmit={(event) => { event.preventDefault(); void handleCommentConfirm() }}
          >
            <div className="comment-dialog-header">
              <div>
                <p className="page-eyebrow">{t('common.appName')}</p>
                <h2 id="approval-comment-title">
                  {commentTarget.decision === ApprovalDecision.Approved
                    ? t('schedules.approve')
                    : commentTarget.decision === ApprovalDecision.Rejected
                      ? t('status.rejected')
                      : t('status.changesRequested')}
                </h2>
              </div>
              <button type="button" className="schedule-form-close" aria-label={t('common.close')} onClick={() => setCommentTarget(null)}>×</button>
            </div>
            <div className="comment-dialog-body">
              <p>
                {commentTarget.decision === ApprovalDecision.Approved
                  ? t('approvals.approveCommentPrompt')
                  : commentTarget.decision === ApprovalDecision.Rejected
                    ? t('approvals.rejectCommentPrompt')
                    : t('approvals.changesCommentPrompt')}
              </p>
              <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={4} autoFocus placeholder={t('approvals.commentsPlaceholder')} />
            </div>
            <div className="comment-dialog-actions">
              <button type="button" className="app-button app-button--secondary" onClick={() => setCommentTarget(null)}>{t('common.cancel')}</button>
              <button type="submit" className="app-button app-button--primary">
                {commentTarget.decision === ApprovalDecision.Approved
                  ? t('schedules.approve')
                  : commentTarget.decision === ApprovalDecision.Rejected
                    ? t('schedules.reject')
                    : t('approvals.requestChanges')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
