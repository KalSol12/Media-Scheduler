import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createSchedule,
  getEmployees,
  getLocations,
  getPrograms,
  getRoleAssignments,
  updateSchedule,
} from '../api/client'
import { useAuth } from '../auth/AuthContext'
import {
  PersonnelRole,
  ScheduleStatus,
  type Employee,
  type EmployeeRoleAssignment,
  type Location,
  type MediaProgram,
  type DailyScheduleEntryDto,
} from '../api/types'
import {
  ecToLocalDateTime,
  ethiopianDate,
  localToEcTime,
  toEthiopic,
  type EcDate,
  type EcTime,
} from '../utils/ethiopian'
import { EcDatePicker, EcTimePicker, PersonnelPicker, selectCls } from './schedulePickers'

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

const formFromSchedule = (s: DailyScheduleEntryDto): ScheduleFormState => {
  const start = new Date(s.startTime)
  const end = new Date(s.endTime)
  return {
    programId: String(s.programId),
    locationId: String(s.locationId),
    ecDate: toEthiopic(start),
    startTime: localToEcTime(start),
    endTime: localToEcTime(end),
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
  ecDate: ecDate ?? toEthiopic(new Date()),
  startTime: { hour: 8, minute: 0, period: 'AM' },
  endTime: { hour: 9, minute: 0, period: 'AM' },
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
  onSaved,
  onCancel,
}: {
  lockEcDate?: EcDate
  showCameramen?: boolean
  initial?: DailyScheduleEntryDto
  onSaved: () => void | Promise<void>
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const monthNames = t('calendar.months', { returnObjects: true }) as string[]
  const { user } = useAuth()
  const editingId = initial?.id ?? null

  const [programs, setPrograms] = useState<MediaProgram[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [roleAssignments, setRoleAssignments] = useState<
    EmployeeRoleAssignment[]
  >([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [form, setForm] = useState<ScheduleFormState>(() =>
    initial ? formFromSchedule(initial) : emptyForm(lockEcDate),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      getPrograms(),
      getLocations(),
      getRoleAssignments(),
      getEmployees(),
    ])
      .then(([p, l, ra, e]) => {
        setPrograms(p)
        setLocations(l)
        setRoleAssignments(ra)
        setEmployees(e)
      })
      .catch(() => setError(t('common.loadFailed')))
  }, [t])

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
      // Ethiopian date + clock selection -> local DateTime -> UTC ISO
      const ecDate = lockEcDate ?? form.ecDate
      const startLocal = ecToLocalDateTime(ecDate, form.startTime)
      const endLocal = ecToLocalDateTime(ecDate, form.endTime)
      if (endLocal <= startLocal) {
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
        startTime: startLocal.toISOString(),
        endTime: endLocal.toISOString(),
        status: Number(form.status),
        workContent: form.workContent || null,
        ethiopianDate: ethiopianDate(startLocal),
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
    <form onSubmit={handleSubmit} className="schedule-form surface-card">
      <div className="schedule-form-heading">
        <div>
          <p className="page-eyebrow">{t('common.appName')}</p>
          <h2>{initial ? t('schedules.editSchedule') : t('schedules.newSchedule')}</h2>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="schedule-form-close"
          aria-label={t('common.close')}
        >
          ×
        </button>
      </div>
      {error && (
        <div role="alert" className="sm:col-span-2 lg:col-span-3 app-alert app-alert--error whitespace-pre-line">
          {error}
        </div>
      )}
      <label className="block text-sm">
        <span className="block text-slate-600 mb-1">
          {t('schedules.program')} <span className="text-red-500">*</span>
        </span>
        <select
          required
          value={form.programId}
          onChange={(e) => setForm({ ...form, programId: e.target.value })}
          className={selectCls}
        >
          <option value="">{t('schedules.selectPlaceholder')}</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="block text-slate-600 mb-1">
          {t('schedules.location')} <span className="text-red-500">*</span>
        </span>
        <select
          required
          value={form.locationId}
          onChange={(e) => setForm({ ...form, locationId: e.target.value })}
          className={selectCls}
        >
          <option value="">{t('schedules.selectPlaceholder')}</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.locationName}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="block text-slate-600 mb-1">
          {t('schedules.workContent')}
        </span>
        <input
          type="text"
          value={form.workContent}
          onChange={(e) => setForm({ ...form, workContent: e.target.value })}
          className="w-full border border-slate-300 rounded-lg px-2.5 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow"
        />
      </label>
      <div className="block text-sm">
        <span className="block text-slate-600 mb-1">
          {t('schedules.ethiopianDate')}{' '}
          <span className="text-red-500">*</span>
        </span>
        {lockEcDate ? (
          <div className="border border-slate-200 bg-slate-50 rounded-lg px-3 py-2 text-sm text-gray-700">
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
          {t('schedules.preparedBy')}
        </span>
        <input
          type="text"
          value={form.preparedBy}
          onChange={(e) => setForm({ ...form, preparedBy: e.target.value })}
          className="w-full border border-slate-300 rounded-lg px-2.5 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-shadow"
        />
      </label>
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

      <div
        className={`grid grid-cols-1 gap-4 ${showCameramen ? 'sm:grid-cols-2 lg:grid-cols-3' : ''} sm:col-span-2 lg:col-span-3`}
      >
        <div className="block text-sm">
          <span className="block text-slate-600 mb-1">
            {t('schedules.selectReporters')}
          </span>
          <PersonnelPicker
            employees={reporters}
            selected={form.reporters}
            onChange={(v) => setForm({ ...form, reporters: v })}
            emptyText={t('schedules.noReportersAvailable')}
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
              <PersonnelPicker
                employees={cameramen}
                selected={form.cameramen}
                onChange={(v) => setForm({ ...form, cameramen: v })}
                emptyText={t('schedules.noCameramenAvailable')}
              />
              <span className="block text-xs text-gray-400 mt-1">
                {multiSelectValue(form.cameramen)}
              </span>
            </div>
            <div className="block text-sm">
              <span className="block text-slate-600 mb-1">
                {t('schedules.selectDirectors')}
              </span>
              <PersonnelPicker
                employees={directors}
                selected={form.directors}
                onChange={(v) => setForm({ ...form, directors: v })}
                emptyText={t('schedules.noDirectorsAvailable')}
              />
              <span className="block text-xs text-gray-400 mt-1">
                {multiSelectValue(form.directors)}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="sm:col-span-2 lg:col-span-3 flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="app-button app-button--primary"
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
    </form>
  )
}
