import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  getEmployees,
  getLocations,
  getPrograms,
  getSchedules,
} from '../api/client'
import {
  PersonnelRole,
  ScheduleStatus,
  type Employee,
  type Location,
  type MediaProgram,
  type DailyScheduleEntryDto,
} from '../api/types'
import { cameramanNames, reporterNames } from '../utils/personnel'
import {
  ecAddDays,
  ecAddMonths,
  ecDaysInMonth,
  ecLabel,
  ecLabelShort,
  ecMonthNames,
  ecPathParam,
  ecWeekStart,
  ecWeekdayIndex,
  ethiopianClock,
  ethiopianDate,
  ethiopianRange,
  fromEthiopic,
  sameEcDay,
  toEthiopic,
  type EcDate,
} from '../utils/ethiopian'

type View = 'day' | 'week' | 'month'

const statusColor: Record<number, string> = {
  [ScheduleStatus.Draft]: 'bg-gray-200 text-slate-700',
  [ScheduleStatus.Pending]: 'bg-yellow-200 text-yellow-900',
  [ScheduleStatus.Approved]: 'bg-green-200 text-green-900',
  [ScheduleStatus.Rejected]: 'bg-red-200 text-red-900',
  [ScheduleStatus.Withdrawn]: 'bg-gray-300 text-slate-600',
  [ScheduleStatus.ChangesRequested]: 'bg-orange-200 text-orange-900',
}

const statusKey: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status.draft',
  [ScheduleStatus.Pending]: 'status.pending',
  [ScheduleStatus.Approved]: 'status.approved',
  [ScheduleStatus.Rejected]: 'status.rejected',
  [ScheduleStatus.Withdrawn]: 'status.withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status.changesRequested',
}

// Gregorian "YYYY-MM-DD" for the print-report query param
const toDateInput = (ec: EcDate) => {
  const d = fromEthiopic(ec)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function Chip({ s, compact }: { s: DailyScheduleEntryDto; compact?: boolean }) {
  const { t } = useTranslation()
  const reporters = reporterNames(s)
  const cameramen = cameramanNames(s)
  const clock = ethiopianClock(new Date(s.startTime))
  return (
    <div
      className={`rounded px-1.5 py-0.5 text-xs ${statusColor[s.status] ?? 'bg-gray-100'}`}
      title={`${s.programTitle ?? ''} ${ethiopianRange(s.startTime, s.endTime)} | ${statusKey[s.status] ? t(statusKey[s.status]) : s.status} | R: ${reporters || '—'} C: ${cameramen || '—'}`}
    >
      <span className="font-medium">{clock}</span>{' '}
      {compact ? (
        <span className="truncate">{s.programTitle ?? `#${s.programId}`}</span>
      ) : (
        <span>{s.programTitle ?? `#${s.programId}`}</span>
      )}
    </div>
  )
}

export default function CalendarPage() {
  const { t } = useTranslation()
  const [view, setView] = useState<View>('month')
  const [cursor, setCursor] = useState<EcDate>(() => toEthiopic(new Date()))
  const [schedules, setSchedules] = useState<DailyScheduleEntryDto[]>([])
  const [programs, setPrograms] = useState<MediaProgram[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [fProgram, setFProgram] = useState('')
  const [fLocation, setFLocation] = useState('')
  const [fReporter, setFReporter] = useState('')
  const [fCameraman, setFCameraman] = useState('')
  const [fStatus, setFStatus] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [s, p, l, e] = await Promise.all([
        getSchedules(),
        getPrograms(),
        getLocations(),
        getEmployees(),
      ])
      setSchedules(s)
      setPrograms(p)
      setLocations(l)
      setEmployees(e)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const personnelName = (s: DailyScheduleEntryDto, role: number) =>
    s.personnel.find((p) => p.role === role)?.employeeName ?? ''

  const filtered = useMemo(
    () =>
      schedules.filter((s) => {
        if (fProgram && s.programId !== Number(fProgram)) return false
        if (fLocation && s.locationId !== Number(fLocation)) return false
        if (fStatus && s.status !== Number(fStatus)) return false
        if (fReporter) {
          const names = personnelName(s, PersonnelRole.Reporter)
          const emp = employees.find((e) => e.id === Number(fReporter))
          if (!emp || names !== emp.fullName) return false
        }
        if (fCameraman) {
          const names = personnelName(s, PersonnelRole.Cameraman)
          const emp = employees.find((e) => e.id === Number(fCameraman))
          if (!emp || names !== emp.fullName) return false
        }
        return true
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schedules, fProgram, fLocation, fStatus, fReporter, fCameraman, employees],
  )

  const onDate = (ec: EcDate) =>
    filtered
      .filter((s) => sameEcDay(s.startTime, ec))
      .sort((a, b) => a.startTime.localeCompare(b.startTime))

  const navigate = (dir: 1 | -1) => {
    setCursor((c) => {
      if (view === 'day') return ecAddDays(c, dir)
      if (view === 'week') return ecAddDays(c, dir * 7)
      return ecAddMonths(c, dir)
    })
  }

  const todayEc = toEthiopic(new Date())
  const isToday = (ec: EcDate) =>
    ec.year === todayEc.year &&
    ec.month === todayEc.month &&
    ec.day === todayEc.day

  const weekdaysShort = t('calendar.weekdaysShort', {
    returnObjects: true,
  }) as string[]
  const weekdaysFull = t('calendar.weekdays', {
    returnObjects: true,
  }) as string[]

  const periodLabel =
    view === 'day'
      ? `${weekdaysFull[ecWeekdayIndex(cursor)]}, ${ecLabel(cursor)}`
      : view === 'week'
        ? `${ecLabelShort(ecWeekStart(cursor))} – ${ecLabelShort(ecAddDays(ecWeekStart(cursor), 6))}`
        : `${ecMonthNames[cursor.month - 1]} ${cursor.year}`

  // Week view: 7 EC days starting Monday of cursor's week
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) =>
        ecAddDays(ecWeekStart(cursor), i),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cursor],
  )

  // Month view: Ethiopian month grid — 30 days (+Pagume 5/6), Monday start
  const monthCells = useMemo(() => {
    const days = ecDaysInMonth(cursor.year, cursor.month)
    const offset = ecWeekdayIndex({ year: cursor.year, month: cursor.month, day: 1 })
    const cells: (EcDate | null)[] = Array(offset).fill(null)
    for (let d = 1; d <= days; d++)
      cells.push({ year: cursor.year, month: cursor.month, day: d })
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [cursor])

  const selectCls =
    'border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white'

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h1 className="text-2xl font-semibold text-slate-900">
          {t('pages.calendar')}
        </h1>
        <div className="flex rounded-md border border-gray-300 overflow-hidden">
          {(['day', 'week', 'month'] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-3 py-1.5 text-sm capitalize ${
                view === v
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-700 hover:bg-gray-100'
              }`}
            >
              {t(`calendar.${v}`)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => navigate(-1)}
            className="px-2 py-1 border border-gray-300 rounded text-sm"
          >
            ‹
          </button>
          <button
            onClick={() => setCursor(toEthiopic(new Date()))}
            className="px-3 py-1 border border-gray-300 rounded text-sm"
          >
            {t('common.today')}
          </button>
          <button
            onClick={() => navigate(1)}
            className="px-2 py-1 border border-gray-300 rounded text-sm"
          >
            ›
          </button>
        </div>
        <span className="text-sm font-medium text-slate-700">{periodLabel}</span>
        {view === 'day' && (
          <Link
            to={`/print/schedule?date=${toDateInput(cursor)}`}
            target="_blank"
            className="ml-auto px-3 py-1.5 bg-gray-800 text-white text-sm rounded-md hover:bg-gray-900"
          >
            {t('calendar.printReport')}
          </Link>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-4">
        <select
          value={fProgram}
          onChange={(e) => setFProgram(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allPrograms')}</option>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
        <select
          value={fLocation}
          onChange={(e) => setFLocation(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allLocations')}</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.locationName}
            </option>
          ))}
        </select>
        <select
          value={fReporter}
          onChange={(e) => setFReporter(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allReporters')}</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName}
            </option>
          ))}
        </select>
        <select
          value={fCameraman}
          onChange={(e) => setFCameraman(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allCameramen')}</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName}
            </option>
          ))}
        </select>
        <select
          value={fStatus}
          onChange={(e) => setFStatus(e.target.value)}
          className={selectCls}
        >
          <option value="">{t('calendar.allStatuses')}</option>
          {Object.keys(statusKey).map((v) => (
            <option key={v} value={v}>
              {t(statusKey[Number(v)])}
            </option>
          ))}
        </select>
        {/* Ethiopian date jump: year / month / day */}
        <select
          value={cursor.year}
          onChange={(e) =>
            setCursor({
              ...cursor,
              year: Number(e.target.value),
              day: Math.min(
                cursor.day,
                ecDaysInMonth(Number(e.target.value), cursor.month),
              ),
            })
          }
          className={selectCls}
          aria-label={t('schedules.ecYear')}
        >
          {Array.from(
            { length: 15 },
            (_, i) => todayEc.year - 5 + i,
          ).map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select
          value={cursor.month}
          onChange={(e) => {
            const month = Number(e.target.value)
            setCursor({
              ...cursor,
              month,
              day: Math.min(cursor.day, ecDaysInMonth(cursor.year, month)),
            })
          }}
          className={selectCls}
          aria-label={t('schedules.ecMonth')}
        >
          {ecMonthNames.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
        <select
          value={cursor.day}
          onChange={(e) =>
            setCursor({ ...cursor, day: Number(e.target.value) })
          }
          className={selectCls}
          aria-label={t('schedules.ecDay')}
        >
          {Array.from(
            { length: ecDaysInMonth(cursor.year, cursor.month) },
            (_, i) => i + 1,
          ).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-slate-500">{t('common.loading')}</div>
      ) : view === 'day' ? (
        <DayView schedules={onDate(cursor)} />
      ) : view === 'week' ? (
        <div className="grid grid-cols-7 gap-2">
          {weekDays.map((d) => (
            <Link
              key={ecLabelShort(d)}
              to={`/schedule/day/${ecPathParam(d)}`}
              className="bg-white border border-slate-200 rounded-xl shadow-sm p-2 min-h-40 block hover:border-blue-300 hover:shadow-sm"
            >
              <div
                className={`text-sm font-medium mb-2 ${isToday(d) ? 'text-indigo-600' : 'text-slate-600'}`}
              >
                {weekdaysShort[ecWeekdayIndex(d)]} {d.day}{' '}
                {ecMonthNames[d.month - 1]}
                {d.year !== cursor.year ? ` ${d.year}` : ''}
              </div>
              <div className="space-y-1">
                {onDate(d).map((s) => (
                  <Chip key={s.id} s={s} compact />
                ))}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="grid grid-cols-7 border-b border-gray-200">
            {weekdaysShort.map((d) => (
              <div
                key={d}
                className="px-2 py-1.5 text-xs font-medium text-slate-500 bg-gray-50"
              >
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthCells.map((ec, i) => {
              const items = ec ? onDate(ec) : []
              return (
                <Link
                  key={ec ? ecLabelShort(ec) : `blank-${i}`}
                  to={ec ? `/schedule/day/${ecPathParam(ec)}` : '#'}
                  className={`border-b border-r border-gray-100 p-1.5 min-h-24 block ${
                    ec
                      ? 'bg-white hover:bg-blue-50'
                      : 'bg-gray-50 pointer-events-none'
                  }`}
                >
                  {ec && (
                    <>
                      <div
                        className={`text-xs mb-1 ${
                          isToday(ec)
                            ? 'font-bold text-indigo-600'
                            : 'text-slate-700'
                        }`}
                      >
                        {ec.day}
                      </div>
                      <div className="space-y-0.5">
                        {items.slice(0, 4).map((s) => (
                          <Chip key={s.id} s={s} compact />
                        ))}
                        {items.length > 4 && (
                          <div className="text-xs text-slate-500">
                            +{items.length - 4} {t('calendar.more')}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mt-4 text-xs text-slate-600">
        {Object.entries(statusColor).map(([v, c]) => (
          <span key={v} className="flex items-center gap-1">
            <span className={`inline-block w-3 h-3 rounded ${c}`} />
            {t(statusKey[Number(v)])}
          </span>
        ))}
      </div>
    </div>
  )
}

function DayView({ schedules }: { schedules: DailyScheduleEntryDto[] }) {
  const { t } = useTranslation()
  const headers = [
    '#',
    t('schedules.program'),
    t('schedules.workContent'),
    t('schedules.location'),
    t('schedules.time'),
    t('schedules.reporter'),
    t('schedules.cameraman'),
    t('schedules.status'),
  ]
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            {headers.map(
              (h) => (
                <th
                  key={h}
                  className="text-left px-3 py-2 font-medium text-slate-600"
                >
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {schedules.length === 0 ? (
            <tr>
              <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                {t('calendar.noSchedulesDay')}
              </td>
            </tr>
          ) : (
            schedules.map((s, idx) => {
              const reporters = reporterNames(s)
              const cameramen = cameramanNames(s)
              return (
                <tr key={s.id} className="border-b border-gray-100">
                  <td className="px-3 py-2 text-slate-800">{idx + 1}</td>
                  <td className="px-3 py-2 text-slate-800">
                    {s.programTitle ?? `#${s.programId}`}
                  </td>
                  <td className="px-3 py-2 text-slate-800">{s.workContent ?? '—'}</td>
                  <td className="px-3 py-2 text-slate-800">
                    {s.locationName ?? `#${s.locationId}`}
                  </td>
                  <td className="px-3 py-2 text-slate-800 whitespace-nowrap">
                    <div className="text-xs text-slate-500">
                      {ethiopianDate(new Date(s.startTime))}
                    </div>
                    {ethiopianRange(s.startTime, s.endTime)}
                  </td>
                  <td className="px-3 py-2 text-slate-800">{reporters || '—'}</td>
                  <td className="px-3 py-2 text-slate-800">{cameramen || '—'}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColor[s.status] ?? 'bg-gray-100'}`}
                    >
                      {statusKey[s.status] ? t(statusKey[s.status]) : s.status}
                    </span>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
