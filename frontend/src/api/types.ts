export interface MediaProgram {
  id: number
  title: string
  description: string
  programType: string
  createdAt: string
}

export interface Location {
  id: number
  locationName: string
  description: string
}

export interface Employee {
  id: number
  employeeCode: string
  fullName: string
  isActive: boolean
  createdAt: string
}

export const PersonnelRole = {
  Reporter: 1,
  Cameraman: 2,
  Director: 3,
} as const
export type PersonnelRole = (typeof PersonnelRole)[keyof typeof PersonnelRole]

export const ScheduleStatus = {
  Draft: 0,
  Pending: 1,
  Approved: 2,
  Rejected: 3,
  Withdrawn: 4,
  ChangesRequested: 5,
} as const
export type ScheduleStatus =
  (typeof ScheduleStatus)[keyof typeof ScheduleStatus]

export const ApprovalDecision = {
  Approved: 1,
  Rejected: 2,
  ChangesRequested: 3,
} as const
export type ApprovalDecision =
  (typeof ApprovalDecision)[keyof typeof ApprovalDecision]

export interface EmployeeRoleAssignment {
  id: number
  employeeId: number
  role: PersonnelRole
  isActive: boolean
}

export interface Approval {
  id: number
  scheduleId: number
  decision: ApprovalDecision
  comments: string
  decidedAt: string
}

export interface SchedulePersonnel {
  id: number
  scheduleId: number
  employeeRoleAssignmentId: number
}

export interface ScheduleDateContainer {
  id: number
  ecYear: number
  ecMonth: number
  ecDay: number
  isClosed: boolean
  closedAtUtc: string | null
  closedBy: string | null
}

export const ReservationStatus = {
  Active: 0,
  Cancelled: 1,
} as const
export type ReservationStatus =
  (typeof ReservationStatus)[keyof typeof ReservationStatus]

// Whole-day cameraman reservation for one Ethiopian calendar day. Independent
// of program schedules — never rendered as a program.
export interface CameramanReservation {
  id: number
  employeeRoleAssignmentId: number
  employeeId: number
  employeeName: string | null
  employeeCode: string | null
  ecYear: number
  ecMonth: number
  ecDay: number
  ethiopianDate: string
  locationId: number | null
  locationName: string | null
  locationOverlap: boolean
  locationOverlapDetail: string | null
  startTime: string
  endTime: string
  status: ReservationStatus
  notes: string | null
  createdBy: string | null
  createdAt: string
  cancelledBy: string | null
  cancelledAt: string | null
  cancelReason: string | null
  isAssigned: boolean
  assignedScheduleEntryId: number | null
  assignedProgramTitle: string | null
  isWholeDay: boolean
}

// Full entity shape used for POST/PUT bodies
export interface DailyScheduleEntry {
  id: number
  programId: number
  locationId: number
  startTime: string
  endTime: string
  status: ScheduleStatus
  createdAt: string
}

// GET response shape (DailyScheduleEntryDto from the API)
export interface DailyScheduleEntryDto {
  id: number
  programId: number | null
  programTitle: string | null
  locationId: number
  locationName: string | null
  startTime: string
  endTime: string
  status: ScheduleStatus
  isReserve: boolean
  statusComment: string | null
  workContent: string | null
  ethiopianDate: string | null
  ethiopianTime: string | null
  preparedBy: string | null
  ownerUserId: string | null
  createdAt: string
  lastUpdatedAt: string
  approval: {
    id: number
    scheduleId: number
    decision: ApprovalDecision
    comments: string
    decidedAt: string
  } | null
  personnel: {
    id: number
    scheduleId: number
    employeeRoleAssignmentId: number
    employeeId: number
    role: PersonnelRole
    employeeName: string
  }[]
}

export const AnnouncementPriority = {
  Low: 0,
  Medium: 1,
  High: 2,
} as const
export type AnnouncementPriority =
  (typeof AnnouncementPriority)[keyof typeof AnnouncementPriority]

export const AnnouncementCategory = {
  General: 0,
  Celebration: 1,
  Urgent: 2,
} as const
export type AnnouncementCategory =
  (typeof AnnouncementCategory)[keyof typeof AnnouncementCategory]

export interface Announcement {
  id: number
  title: string
  message: string
  startDate: string
  endDate: string
  isActive: boolean
  priority: AnnouncementPriority
  category: AnnouncementCategory
  createdBy: string | null
  createdAt: string
  createdByUserId: string | null
}

export interface AnnouncementCreate {
  title: string
  message: string
  startDate: string
  endDate: string
  priority: AnnouncementPriority
  category: AnnouncementCategory
}

export interface AnnouncementUpdate {
  title: string
  message: string
  startDate: string
  endDate: string
  priority: AnnouncementPriority
  category: AnnouncementCategory
  isActive: boolean
}
