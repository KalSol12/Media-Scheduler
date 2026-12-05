import { PersonnelRole, type DailyScheduleEntryDto } from '../api/types'

// Comma-separated names of everyone assigned a given role on a schedule
export const personnelNames = (s: DailyScheduleEntryDto, role: PersonnelRole): string =>
  s.personnel
    .filter((p) => p.role === role && p.employeeName)
    .map((p) => p.employeeName)
    .join(', ')

export const reporterNames = (s: DailyScheduleEntryDto) =>
  personnelNames(s, PersonnelRole.Reporter)

export const cameramanNames = (s: DailyScheduleEntryDto) =>
  personnelNames(s, PersonnelRole.Cameraman)

export const directorNames = (s: DailyScheduleEntryDto) =>
  personnelNames(s, PersonnelRole.Director)
