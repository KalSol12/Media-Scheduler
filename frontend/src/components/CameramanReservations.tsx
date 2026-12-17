import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createCameramanReservations,
  updateCameramanReservation,
} from '../api/client'
import {
  PersonnelRole,
  ScheduleStatus,
  type CameramanReservation,
  type DailyScheduleEntryDto,
  type Employee,
  type EmployeeRoleAssignment,
  type Location,
} from '../api/types'
import {
  ecTimeRangeToUtcDateTimes,
  utcToEcTime,
  type EcDate,
  type EcTime,
} from '../utils/ethiopian'
import { EcTimePicker, FilterDropdown, MultiSelectDropdown } from './schedulePickers'

// Whole-day standby rota for one Ethiopian calendar day (Amharic: ተጠባባቂ).
// Shown as a card alongside the program table — a reservation is never an
// actual program.
export function CameramanReservationsPanel({
  reservations,
  isAdmin,
  onAdd,
  onEdit,
  onCancel,
}: {
  reservations: CameramanReservation[]
  isAdmin: boolean
  onAdd: () => void
  onEdit: (reservation: CameramanReservation) => void
  onCancel: (reservation: CameramanReservation) => void
}) {
  const { t } = useTranslation()

  if (!isAdmin && reservations.length === 0) return null

  return (
    <section className="surface-card cameraman-reservations">
      <div className="cameraman-reservations-head">
        <span className="status-pill status-pill--reserve">
          {t('cameramanReservations.standby')}
        </span>
        <span className="cameraman-reservations-title">
          {t('cameramanReservations.title')}
        </span>
        {reservations.length > 0 && (
          <span className="cameraman-reservations-count">
            {t('cameramanReservations.count', { count: reservations.length })}
          </span>
        )}
        {isAdmin && (
          <button
            type="button"
            className="app-button app-button--secondary cameraman-reservations-add"
            onClick={onAdd}
          >
            {t('cameramanReservations.add')}
          </button>
        )}
      </div>

      {reservations.length === 0 ? (
        <p className="cameraman-reservations-empty">
          {t('cameramanReservations.noReservations')}
        </p>
      ) : (
        <ul className="cameraman-reservations-list">
          {reservations.map((r, idx) => (
            <li key={r.id} className="cameraman-reservations-row">
              <span className="cameraman-reservations-index">{idx + 1}</span>
              <div className="cameraman-reservations-person">
                <strong>{r.employeeName ?? `#${r.employeeId}`}</strong>
                {r.employeeCode && (
                  <span className="cameraman-reservations-code">
                    {r.employeeCode}
                  </span>
                )}
                {r.notes && (
                  <span className="cameraman-reservations-note">{r.notes}</span>
                )}
                {r.locationName && (
                  <span
                    className="cameraman-reservations-note"
                    title={r.locationOverlapDetail ?? undefined}
                  >
                    {r.locationName}
                    {r.locationOverlap
                      ? ` · ${t('cameramanReservations.locationOverlapBadge')}`
                      : ''}
                  </span>
                )}
              </div>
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
                <span className="cameraman-reservations-link">
                  {t('cameramanReservations.assignedTo', {
                    name:
                      r.assignedProgramTitle ?? `#${r.assignedScheduleEntryId}`,
                  })}
                </span>
              )}
              <span className="cameraman-reservations-meta">
                {r.createdBy
                  ? t('cameramanReservations.reservedBy', { name: r.createdBy })
                  : ''}
              </span>
              {isAdmin && (
                <div className="cameraman-reservations-actions">
                  <button
                    type="button"
                    className="app-button app-button--secondary"
                    onClick={() => onEdit(r)}
                  >
                    {t('cameramanReservations.edit')}
                  </button>
                  <button
                    type="button"
                    className="app-button app-button--secondary"
                    onClick={() => onCancel(r)}
                  >
                    {t('cameramanReservations.cancel')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// Reserves one or more cameramen for the whole selected Ethiopian calendar day.
export function CameramanReservationForm({
  date,
  options,
  reservation,
  onSuccess,
  onCancel,
}: {
  date: EcDate
  options: {
    roleAssignments: EmployeeRoleAssignment[]
    employees: Employee[]
    // Program entries for the day that the reservation may optionally be
    // assigned to.
    programs: DailyScheduleEntryDto[]
    // Location list the reservation may optionally be stationed at.
    locations: Location[]
  }
  // When set, the form edits this reservation instead of creating a new one.
  reservation?: CameramanReservation | null
  onSuccess: () => void | Promise<void>
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const isEdit = reservation != null
  const targetDate: EcDate = reservation
    ? { year: reservation.ecYear, month: reservation.ecMonth, day: reservation.ecDay }
    : date
  const [selected, setSelected] = useState<string[]>(
    reservation ? [String(reservation.employeeId)] : [],
  )
  const [allDay, setAllDay] = useState(reservation ? reservation.isWholeDay : true)
  const [startTime, setStartTime] = useState<EcTime>(
    reservation && !reservation.isWholeDay
      ? utcToEcTime(new Date(reservation.startTime))
      : { hour: 8, minute: 0, period: 'day' },
  )
  const [endTime, setEndTime] = useState<EcTime>(
    reservation && !reservation.isWholeDay
      ? utcToEcTime(new Date(reservation.endTime))
      : { hour: 9, minute: 0, period: 'day' },
  )
  const [notes, setNotes] = useState(reservation?.notes ?? '')
  // Optional program to assign the reserved cameraman to. Prefilled when the
  // reservation is already assigned to a program.
  const [programId, setProgramId] = useState(
    reservation?.assignedScheduleEntryId != null
      ? String(reservation.assignedScheduleEntryId)
      : '',
  )
  // Optional location the reserved cameraman is stationed at. Prefilled when
  // the reservation already has one.
  const [locationId, setLocationId] = useState(
    reservation?.locationId != null ? String(reservation.locationId) : '',
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { roleAssignments, employees, programs, locations } = options
  const programOptions = programs
    .filter((p) => p.programId != null)
    .map((p) => ({
      value: String(p.id),
      label: p.programTitle ?? `#${p.programId}`,
    }))
  const locationOptions = locations.map((l) => ({
    value: String(l.id),
    label: l.locationName,
  }))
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

  // Programs already booked at the chosen location in the reservation's window.
  // Informational only — the reservation is still saved (a booked location
  // never blocks it), mirroring the server-side overlap flag.
  const locationOverlaps = useMemo(() => {
    if (!locationId) return []
    const sameLocation = programs.filter(
      (p) =>
        p.locationId === Number(locationId) &&
        !p.isReserve &&
        (p.status === ScheduleStatus.Pending ||
          p.status === ScheduleStatus.Approved),
    )
    if (sameLocation.length === 0) return []
    if (allDay) return sameLocation
    const { startUtc, endUtc } = ecTimeRangeToUtcDateTimes(
      targetDate,
      startTime,
      endTime,
    )
    return sameLocation.filter(
      (p) =>
        new Date(p.startTime) < endUtc && new Date(p.endTime) > startUtc,
    )
  }, [locationId, allDay, programs, targetDate, startTime, endTime])

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError(null)
    if (!isEdit && selected.length === 0) {
      setError(t('cameramanReservations.selectAtLeastOne'))
      return
    }
    const employeeRoleAssignmentIds = selected
      .map((employeeId) =>
        roleAssignments.find(
          (r) =>
            r.employeeId === Number(employeeId) &&
            r.role === PersonnelRole.Cameraman &&
            r.isActive,
        ),
      )
      .filter((r): r is EmployeeRoleAssignment => r !== undefined)
      .map((r) => r.id)

    if (employeeRoleAssignmentIds.length === 0) {
      setError(t('cameramanReservations.selectAtLeastOne'))
      return
    }

    setSaving(true)
    try {
      // The standby window is optional and never conflict-checked; when the
      // user keeps "whole day" no times are sent and the server covers the day.
      const window = allDay
        ? {}
        : (() => {
            const { startUtc, endUtc } = ecTimeRangeToUtcDateTimes(
              targetDate,
              startTime,
              endTime,
            )
            return {
              startTime: startUtc.toISOString(),
              endTime: endUtc.toISOString(),
            }
          })()

      // The chosen program is assigned as-is — the backend never checks the
      // standby time or an existing assignment at that time.
      const scheduleEntryId = programId ? Number(programId) : null
      // The optional location is recorded as-is too — an already-booked
      // location is reported but never blocks the reservation.
      const chosenLocationId = locationId ? Number(locationId) : null

      if (isEdit) {
        await updateCameramanReservation(reservation.id, {
          employeeRoleAssignmentId: employeeRoleAssignmentIds[0],
          ecYear: targetDate.year,
          ecMonth: targetDate.month,
          ecDay: targetDate.day,
          ...window,
          scheduleEntryId,
          locationId: chosenLocationId,
          notes: notes || null,
        })
      } else {
        await createCameramanReservations({
          ecYear: targetDate.year,
          ecMonth: targetDate.month,
          ecDay: targetDate.day,
          employeeRoleAssignmentIds,
          ...window,
          scheduleEntryId,
          locationId: chosenLocationId,
          notes: notes || null,
        })
      }
      await onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.loadFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div role="alert" className="app-alert app-alert--error whitespace-pre-line">
          {error}
        </div>
      )}

      <div>
        <span className="block text-sm font-medium text-gray-700 mb-1">
          {t('cameramanReservations.selectCameramen')}
        </span>
        <MultiSelectDropdown
          employees={eligibleCameramen}
          selected={selected}
          // A reservation holds exactly one cameraman, so editing keeps the
          // most recent choice instead of accumulating a multi-selection.
          onChange={(ids) => setSelected(isEdit ? ids.slice(-1) : ids)}
          placeholder={t('schedules.selectPlaceholder')}
          emptyText={t('schedules.noCameramenAvailable')}
          clearLabel={t('approvals.clearSelection')}
        />
      </div>

      <div>
        <span className="block text-sm font-medium text-gray-700 mb-1">
          {t('cameramanReservations.program')}
        </span>
        <FilterDropdown
          label={t('schedules.program')}
          value={programId}
          options={programOptions}
          allLabel={t('cameramanReservations.noProgram')}
          onChange={setProgramId}
          showPrefix={false}
        />
        <p className="text-xs text-gray-500 mt-1">
          {t('cameramanReservations.optionalProgramHint')}
        </p>
      </div>

      <div>
        <span className="block text-sm font-medium text-gray-700 mb-1">
          {t('cameramanReservations.location')}
        </span>
        <FilterDropdown
          label={t('schedules.location')}
          value={locationId}
          options={locationOptions}
          allLabel={t('cameramanReservations.noLocation')}
          onChange={setLocationId}
          showPrefix={false}
        />
        {locationOverlaps.length > 0 ? (
          <p className="mt-1 text-xs app-alert app-alert--warning">
            {t('cameramanReservations.locationOverlap', {
              names: locationOverlaps
                .map((p) => p.programTitle ?? `#${p.programId}`)
                .join(', '),
            })}
          </p>
        ) : (
          <p className="text-xs text-gray-500 mt-1">
            {t('cameramanReservations.optionalLocationHint')}
          </p>
        )}
      </div>

      <label className="block text-sm">
        <span className="block text-sm font-medium text-gray-700 mb-1">
          {t('cameramanReservations.notes')}
        </span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
        />
      </label>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(e) => setAllDay(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
          {t('cameramanReservations.wholeDay')}
        </label>

        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="block text-sm font-medium text-gray-700 mb-1">
                {t('schedules.startTimeEc')}
              </span>
              <EcTimePicker value={startTime} onChange={setStartTime} />
            </label>
            <label className="block text-sm">
              <span className="block text-sm font-medium text-gray-700 mb-1">
                {t('schedules.endTimeEc')}
              </span>
              <EcTimePicker value={endTime} onChange={setEndTime} />
            </label>
          </div>
        )}

        <p className="text-xs text-gray-500">
          {t('cameramanReservations.optionalTimeHint')}
        </p>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="app-button app-button--secondary"
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          disabled={saving}
          className="app-button app-button--primary"
        >
          {saving ? t('common.saving') : t('cameramanReservations.save')}
        </button>
      </div>
    </form>
  )
}
