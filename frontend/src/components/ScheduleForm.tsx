import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createSchedule,
  getAvailableReservedCameramen,
  updateSchedule,
} from '../api/client'
import { useAuth } from '../auth/AuthContext'
import {
  PersonnelRole,
  ScheduleStatus,
  type CameramanReservation,
  type Employee,
  type EmployeeRoleAssignment,
  type Location,
  type MediaProgram,
  type DailyScheduleEntryDto,
} from '../api/types'
import {
  ecDateApiLabel,
  ecTimeRangeToUtcDateTimes,
  ethiopianToday,
  isEcNightRangeReversed,
  scheduleEcDate,
  utcToEcTime,
  type EcDate,
  type EcTime,
} from '../utils/ethiopian'
import { EcDatePicker, EcTimePicker, FilterDropdown, MultiSelectDropdown } from './schedulePickers'

interface ScheduleFormState {
  programId: string
  locationId: string
  ecDate: EcDate
  startTime: EcTime
  endTime: EcTime
  status: string
  workContent: string
  preparedBy: string
  reporters: string[]
  cameramen: string[]
  directors: string[]
}

export interface ScheduleFormOptions {
  programs: MediaProgram[]
  locations: Location[]
  roleAssignments: EmployeeRoleAssignment[]
  employees: Employee[]
}

const formFromSchedule = (s: DailyScheduleEntryDto): ScheduleFormState => {
  const start = new Date(s.startTime)
  const end = new Date(s.endTime)
  return {
    programId: String(s.programId),
    locationId: String(s.locationId),
    ecDate: scheduleEcDate(s.startTime, s.ethiopianDate),
    startTime: utcToEcTime(start),
    endTime: utcToEcTime(end),
    status: String(s.status),
    workContent: s.workContent ?? '',
    preparedBy: s.preparedBy ?? '',
    reporters: s.personnel
      .filter((p) => p.role === PersonnelRole.Reporter)
      .map((p) => String(p.employeeId)),
    cameramen: s.personnel
      .filter((p) => p.role === PersonnelRole.Cameraman)
      .map((p) => String(p.employeeId)),
    directors: s.personnel
      .filter((p) => p.role === PersonnelRole.Director)
      .map((p) => String(p.employeeId)),
  }
}

const emptyForm = (ecDate?: EcDate): ScheduleFormState => ({
  programId: '',
  locationId: '',
  ecDate: ecDate ?? ethiopianToday(),
  startTime: { hour: 8, minute: 0, period: 'day' },
  endTime: { hour: 9, minute: 0, period: 'day' },
  status: String(ScheduleStatus.Draft),
  workContent: '',
  preparedBy: '',
  reporters: [],
  cameramen: [],
  directors: [],
})

export default function ScheduleForm({
  lockEcDate,
  showCameramen = false,
  initial,
  options,
  onSaved,
  onCancel,
}: {
  lockEcDate?: EcDate
  showCameramen?: boolean
  initial?: DailyScheduleEntryDto
  options: ScheduleFormOptions
  onSaved: () => void | Promise<void>
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const monthNames = t('calendar.months', { returnObjects: true }) as string[]
  const { user } = useAuth()
  const editingId = initial?.id ?? null
  const { programs, locations, roleAssignments, employees } = options
  const [form, setForm] = useState<ScheduleFormState>(() =>
    initial ? formFromSchedule(initial) : emptyForm(lockEcDate),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [availableReserved, setAvailableReserved] = useState<
    CameramanReservation[]
  >([])
  const [loadingReserved, setLoadingReserved] = useState(false)

  // Reserved cameramen for the selected day who are not already assigned to an
  // overlapping program — the selectable candidates for emergency replacement.
  // Fully validated on the backend; this is display only.
  useEffect(() => {
    if (!showCameramen) return
    const ecDate = lockEcDate ?? form.ecDate
    const { startUtc, endUtc } = ecTimeRangeToUtcDateTimes(
      ecDate,
      form.startTime,
      form.endTime,
    )
    if (!startUtc || !endUtc || endUtc <= startUtc) {
      setAvailableReserved([])
      return
    }
    let cancelled = false
    setLoadingReserved(true)
    getAvailableReservedCameramen(
      startUtc.toISOString(),
      endUtc.toISOString(),
      editingId ?? undefined,
    )
      .then((list) => {
        if (!cancelled) setAvailableReserved(list)
      })
      .catch(() => {
        if (!cancelled) setAvailableReserved([])
      })
      .finally(() => {
        if (!cancelled) setLoadingReserved(false)
      })
    return () => {
      cancelled = true
    }
  }, [
    showCameramen,
    lockEcDate,
    form.ecDate,
    form.startTime,
    form.endTime,
    editingId,
  ])

  // Employees eligible for each role: active employee + active role assignment
  const eligibleFor = (role: PersonnelRole) =>
    employees.filter(
      (e) =>
        e.isActive &&
        roleAssignments.some(
          (r) => r.employeeId === e.id && r.role === role && r.isActive,
        ),
    )
  const reporters = eligibleFor(PersonnelRole.Reporter)
  const cameramen = eligibleFor(PersonnelRole.Cameraman)
  const directors = eligibleFor(PersonnelRole.Director)

  const multiSelectValue = (selected: string[]) =>
    selected.length
      ? t('schedules.selectedCount', { count: selected.length })
      : ''

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      if (!form.programId || !form.locationId) {
        setError(t('schedules.selectRequired'))
        setSaving(false)
        return
      }
      // Ethiopian date + clock selection -> UTC DateTime (Ethiopia UTC+3) -> ISO
      const ecDate = lockEcDate ?? form.ecDate
      const { startUtc, endUtc } = ecTimeRangeToUtcDateTimes(
        ecDate,
        form.startTime,
        form.endTime,
      )
      if (
        isEcNightRangeReversed(form.startTime, form.endTime) ||
        endUtc <= startUtc
      ) {
        setError(t('schedules.invalidTimeRange'))
        setSaving(false)
        return
      }
      // Resolve personnel selections to active role assignments BEFORE
      // saving — the backend validates conflicts and writes everything in
      // one transaction, so a bad assignment rejects the whole save.
      const selections = [
        ...form.reporters.map((employeeId) => ({
          employeeId,
          role: PersonnelRole.Reporter,
        })),
        ...(showCameramen
          ? form.cameramen.map((employeeId) => ({
              employeeId,
              role: PersonnelRole.Cameraman,
            }))
          : []),
        ...(showCameramen
          ? form.directors.map((employeeId) => ({
              employeeId,
              role: PersonnelRole.Director,
            }))
          : []),
      ]
      const personnelRoleAssignmentIds: number[] = []
      const missingPersonnel: string[] = []
      for (const p of selections) {
        const employeeId = Number(p.employeeId)
        const ra = roleAssignments.find(
          (r) =>
            r.employeeId === employeeId &&
            r.role === p.role &&
            r.isActive,
        )
        if (!ra) {
          const emp = employees.find((e) => e.id === employeeId)
          missingPersonnel.push(
            `${emp?.fullName ?? `Employee #${employeeId}`} (${
              p.role === PersonnelRole.Reporter
                ? t('roles.reporter')
                : p.role === PersonnelRole.Director
                  ? t('roles.director')
                  : t('roles.cameraman')
            })`,
          )
          continue
        }
        personnelRoleAssignmentIds.push(ra.id)
      }
      if (missingPersonnel.length > 0) {
        setError(missingPersonnel.join('\n'))
        setSaving(false)
        return
      }

      const payload = {
        programId: Number(form.programId),
        locationId: Number(form.locationId),
        startTime: startUtc.toISOString(),
        endTime: endUtc.toISOString(),
        status: Number(form.status),
        workContent: form.workContent || null,
        ethiopianDate: ecDateApiLabel(ecDate),
        preparedBy: form.preparedBy || user?.fullName || null,
        personnelRoleAssignmentIds,
      }
      if (editingId !== null) {
        await updateSchedule(editingId, { id: editingId, ...payload })
      } else {
        await createSchedule(payload)
      }

      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="schedule-form">
      <section className="schedule-form-section schedule-form-details">
        <div className="schedule-form-section-heading">
          <div className="schedule-form-section-title"><span className="schedule-form-section-number">01</span><span>{t('schedules.detailsSection')}</span></div>
        </div>
        <div className="schedule-form-details-grid">
          <div className="block text-sm">
            <span className="block text-slate-600 mb-1">{t('schedules.program')} <span className="text-red-500">*</span></span>
            <FilterDropdown
              label={t('schedules.program')}
              value={form.programId}
              options={programs.map((p) => ({ value: String(p.id), label: p.title }))}
              allLabel={t('schedules.selectPlaceholder')}
              onChange={(programId) => setForm({ ...form, programId })}
              showPrefix={false}
            />
          </div>
          <div className="block text-sm">
            <span className="block text-slate-600 mb-1">{t('schedules.location')} <span className="text-red-500">*</span></span>
            <FilterDropdown
              label={t('schedules.location')}
              value={form.locationId}
              options={locations.map((l) => ({ value: String(l.id), label: l.locationName }))}
              allLabel={t('schedules.selectPlaceholder')}
              onChange={(locationId) => setForm({ ...form, locationId })}
              showPrefix={false}
            />
          </div>
          <label className="block text-sm">
            <span className="block text-slate-600 mb-1">{t('schedules.workContent')}</span>
            <input type="text" value={form.workContent} onChange={(e) => setForm({ ...form, workContent: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow" />
          </label>
        </div>
      </section>
      <section className="schedule-form-section schedule-form-timing">
        <div className="schedule-form-section-heading">
          <div className="schedule-form-section-title"><span className="schedule-form-section-number">02</span><span>{t('schedules.timingSection')}</span></div>
        </div>
        <div className="schedule-form-timing-grid">
      <div className="block text-sm">
        <span className="block text-slate-600 mb-1">
          {t('schedules.ethiopianDate')}{' '}
          <span className="text-red-500">*</span>
        </span>
        {lockEcDate ? (
          <div className="schedule-form-locked-date">
            <span aria-hidden="true">▦</span>
            {`${lockEcDate.day} ${monthNames[lockEcDate.month - 1]} ${lockEcDate.year}`}
          </div>
        ) : (
          <>
            <EcDatePicker
              value={form.ecDate}
              onChange={(d) => setForm({ ...form, ecDate: d })}
            />
            <span className="block text-xs text-gray-400 mt-1">
              {`${form.ecDate.day} ${monthNames[form.ecDate.month - 1]} ${form.ecDate.year}`}
            </span>
          </>
        )}
      </div>
      <label className="block text-sm">
        <span className="block text-slate-600 mb-1">
          {t('schedules.startTimeEc')} <span className="text-red-500">*</span>
        </span>
        <EcTimePicker
          value={form.startTime}
          onChange={(t) => setForm({ ...form, startTime: t })}
        />
      </label>
      <label className="block text-sm">
        <span className="block text-slate-600 mb-1">
          {t('schedules.endTimeEc')} <span className="text-red-500">*</span>
        </span>
        <EcTimePicker
          value={form.endTime}
          onChange={(t) => setForm({ ...form, endTime: t })}
        />
      </label>
        </div>
      </section>
      <section className="schedule-form-section schedule-form-personnel">
        <div className="schedule-form-section-heading">
          <div className="schedule-form-section-title"><span className="schedule-form-section-number">03</span><span>{t('schedules.personnelSection')}</span></div>
        </div>
        <div className="schedule-form-personnel-grid">
        <label className="block text-sm schedule-form-prepared-by">
          <span className="block text-slate-600 mb-1">{t('schedules.preparedBy')}</span>
          <input type="text" value={form.preparedBy} onChange={(e) => setForm({ ...form, preparedBy: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow" />
        </label>
        <div className="block text-sm">
          <span className="block text-slate-600 mb-1">
            {t('schedules.selectReporters')}
          </span>
          <MultiSelectDropdown
            employees={reporters}
            selected={form.reporters}
            onChange={(v) => setForm({ ...form, reporters: v })}
            placeholder={t('schedules.selectPlaceholder')}
            emptyText={t('schedules.noReportersAvailable')}
            clearLabel={t('approvals.clearSelection')}
          />
          <span className="block text-xs text-gray-400 mt-1">
            {multiSelectValue(form.reporters)}
          </span>
        </div>
        {showCameramen && (
          <>
            <div className="block text-sm">
              <span className="block text-slate-600 mb-1">
                {t('schedules.selectCameramen')}
              </span>
              <MultiSelectDropdown
                employees={cameramen}
                selected={form.cameramen}
                onChange={(v) => setForm({ ...form, cameramen: v })}
                placeholder={t('schedules.selectPlaceholder')}
                emptyText={t('schedules.noCameramenAvailable')}
                clearLabel={t('approvals.clearSelection')}
              />
              <span className="block text-xs text-gray-400 mt-1">
                {multiSelectValue(form.cameramen)}
              </span>
            </div>
            <div className="block text-sm schedule-form-reserved">
              <span className="block text-slate-600 mb-1">
                {t('cameramanReservations.availableForProgram')}
              </span>
              {loadingReserved ? (
                <span className="block text-xs text-slate-400">
                  {t('common.loading')}
                </span>
              ) : availableReserved.length === 0 ? (
                <span className="block text-xs text-slate-400">
                  {t('cameramanReservations.noAvailableForProgram')}
                </span>
              ) : (
                <div className="schedule-form-reserved-chips">
                  {availableReserved.map((r) => {
                    const employeeId = String(r.employeeId)
                    const picked = form.cameramen.includes(employeeId)
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={picked}
                        title={r.employeeCode ?? undefined}
                        className={`schedule-form-reserved-chip ${
                          picked ? 'is-picked' : ''
                        }`}
                        onClick={() =>
                          setForm({
                            ...form,
                            cameramen: [...form.cameramen, employeeId],
                          })
                        }
                      >
                        <span className="status-pill status-pill--reserve">
                          {t('cameramanReservations.standby')}
                        </span>
                        {r.employeeName ?? `#${r.employeeId}`}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="block text-sm">
              <span className="block text-slate-600 mb-1">
                {t('schedules.selectDirectors')}
              </span>
              <MultiSelectDropdown
                employees={directors}
                selected={form.directors}
                onChange={(v) => setForm({ ...form, directors: v })}
                placeholder={t('schedules.selectPlaceholder')}
                emptyText={t('schedules.noDirectorsAvailable')}
                clearLabel={t('approvals.clearSelection')}
              />
              <span className="block text-xs text-gray-400 mt-1">
                {multiSelectValue(form.directors)}
              </span>
            </div>
          </>
        )}
        </div>
        {error && (
          <div role="alert" aria-live="assertive" className="schedule-form-error app-alert app-alert--error whitespace-pre-line">
            <span className="schedule-form-error-icon" aria-hidden="true">!</span>
            <span>{error}</span>
          </div>
        )}
      </section>

      <div className="schedule-form-actions">
        <span className="schedule-form-review-note">{t('schedules.reviewBeforeCreate')}</span>
        <div className="schedule-form-action-buttons">
        <button
          type="submit"
          disabled={saving}
          className="app-button app-button--primary schedule-form-submit"
        >
          {saving
            ? t('common.saving')
            : editingId !== null
              ? t('common.update')
              : t('common.create')}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="app-button app-button--secondary"
        >
          {t('common.cancel')}
        </button>
        </div>
      </div>
    </form>
  )
}
