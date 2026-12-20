const API_URL = import.meta.env.VITE_API_URL?.replace(/\/+$/, '')
const BASE_URL = API_URL || (import.meta.env.DEV ? 'http://localhost:5003/api' : '/api')

export const getToken = () => localStorage.getItem('ms_token')
export const setToken = (token: string | null) => {
  if (token) localStorage.setItem('ms_token', token)
  else localStorage.removeItem('ms_token')
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...options,
  })
  if (res.status === 204) return undefined as T
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const conflicts: string[] | undefined =
      body?.errors?.conflicts ?? body?.errors?.ValidationErrors?.flatMap?.(
        (v: Record<string, string[]>) => Object.values(v).flat(),
      )
    if (conflicts?.length) {
      throw new Error(conflicts.join('\n'))
    }
    const detail =
      body?.message ||
      body?.title ||
      body?.errors && Object.values(body.errors).flat().join('; ') ||
      `Request failed (${res.status})`
    throw new Error(String(detail))
  }
  return body as T
}

const get = <T>(path: string) => request<T>(path)
const post = <T>(path: string, data: object) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(data) })
const put = <T>(path: string, data: object) =>
  request<T>(path, { method: 'PUT', body: JSON.stringify(data) })
const del = <T>(path: string, data?: object) =>
  request<T>(path, {
    method: 'DELETE',
    ...(data ? { body: JSON.stringify(data) } : {}),
  })

import type {
  Approval,
  Announcement,
  AnnouncementCreate,
  AnnouncementUpdate,
  CameramanReservation,
  Employee,
  EmployeeRoleAssignment,
  Location,
  MediaProgram,
  ScheduleDateContainer,
  DailyScheduleEntryDto,
  SchedulePersonnel,
} from './types'

// Full entity shape used for POST/PUT bodies
export interface DailyScheduleEntry {
  id: number
  programId?: number | null
  locationId: number
  startTime: string
  endTime: string
  status: number
  workContent?: string | null
  ethiopianDate?: string | null
  preparedBy?: string | null
  isReserve?: boolean
}

// MediaPrograms
export const getPrograms = () => get<MediaProgram[]>('/mediaprograms')
export const createProgram = (data: object) =>
  post<MediaProgram>('/mediaprograms', data)
export const updateProgram = (id: number, data: object) =>
  put<void>(`/mediaprograms/${id}`, data)
export const deleteProgram = (id: number) => del<void>(`/mediaprograms/${id}`)

// Locations
export const getLocations = () => get<Location[]>('/locations')
export const createLocation = (data: object) =>
  post<Location>('/locations', data)
export const updateLocation = (id: number, data: object) =>
  put<void>(`/locations/${id}`, data)
export const deleteLocation = (id: number) => del<void>(`/locations/${id}`)

// Employees
export const getEmployees = () => get<Employee[]>('/employees')
export const createEmployee = (data: object) =>
  post<Employee>('/employees', data)
export const updateEmployee = (id: number, data: object) =>
  put<void>(`/employees/${id}`, data)
export interface EmployeeDeletionCheck {
  employeeId: number
  employeeName: string
  username: string | null
  linkedAccountCount: number
  hasScheduleAssignments: boolean
}
export const getEmployeeDeletionCheck = (id: number) =>
  get<EmployeeDeletionCheck>(`/employees/${id}/deletion-check`)
export const deleteEmployee = (id: number) => del<void>(`/employees/${id}`)

// EmployeeRoleAssignments
export const getRoleAssignments = () =>
  get<EmployeeRoleAssignment[]>('/employeeroleassignments')
export const createRoleAssignment = (data: object) =>
  post<EmployeeRoleAssignment>('/employeeroleassignments', data)
export const updateRoleAssignment = (id: number, data: object) =>
  put<EmployeeRoleAssignment>(`/employeeroleassignments/${id}`, data)
export const deleteRoleAssignment = (id: number) =>
  del<void>(`/employeeroleassignments/${id}`)

// Schedules
export const getSchedules = () => get<DailyScheduleEntryDto[]>('/schedules')
export const getMySchedules = () => get<DailyScheduleEntryDto[]>('/schedules/my')
export const createSchedule = (data: object) =>
  post<DailyScheduleEntryDto>('/schedules', data)
export const updateSchedule = (id: number, data: object) =>
  put<void>(`/schedules/${id}`, data)
export const deleteSchedule = (id: number) => del<void>(`/schedules/${id}`)
export const submitSchedule = (id: number, comment?: string) =>
  post<void>(`/schedules/${id}/submit`, { comment: comment || null })
export const withdrawSchedule = (id: number, comment?: string) =>
  post<void>(`/schedules/${id}/withdraw`, { comment: comment || null })

// Date containers (one per Ethiopian calendar day)
export interface DateContainerResult {
  container: ScheduleDateContainer | null
  entries: DailyScheduleEntryDto[]
  reservations: CameramanReservation[]
}
export const getSchedulesByDate = (
  year: number,
  month: number,
  day: number,
) => get<DateContainerResult>(`/schedules/date/${year}/${month}/${day}`)
export const closeDate = (year: number, month: number, day: number) =>
  post<ScheduleDateContainer>(`/schedules/date/${year}/${month}/${day}/close`, {})
export const reopenDate = (year: number, month: number, day: number) =>
  post<ScheduleDateContainer>(`/schedules/date/${year}/${month}/${day}/reopen`, {})

// Cameraman reservations (whole-day, independent of program schedules)
export const getCameramanReservationsByDate = (
  year: number,
  month: number,
  day: number,
) =>
  get<CameramanReservation[]>(
    `/cameramanreservations/date/${year}/${month}/${day}`,
  )
export const getAvailableReservedCameramen = (
  startTime: string,
  endTime: string,
  excludeScheduleId?: number,
) => {
  const params = new URLSearchParams({ startTime, endTime })
  if (excludeScheduleId != null)
    params.set('excludeScheduleId', String(excludeScheduleId))
  return get<CameramanReservation[]>(
    `/cameramanreservations/available?${params.toString()}`,
  )
}
// Active reservations overlapping a UTC window — one call per calendar view.
export const getCameramanReservationsRange = (
  startTime: string,
  endTime: string,
) => {
  const params = new URLSearchParams({ startTime, endTime })
  return get<CameramanReservation[]>(
    `/cameramanreservations/range?${params.toString()}`,
  )
}
export interface CreateCameramanReservationPayload {
  ecYear: number
  ecMonth: number
  ecDay: number
  employeeRoleAssignmentIds: number[]
  // Optional standby window (ISO). Omit for a whole-day reservation.
  startTime?: string | null
  endTime?: string | null
  // Optional program to assign the reserved cameraman(s) to. Assigned as-is,
  // with no time or existing-assignment check.
  scheduleEntryId?: number | null
  // Optional location the cameraman is set aside at. A booked location is
  // allowed — the overlap is only reported, never enforced.
  locationId?: number | null
  notes?: string | null
}
export const createCameramanReservations = (
  data: CreateCameramanReservationPayload,
) => post<CameramanReservation[]>('/cameramanreservations', data)
export interface UpdateCameramanReservationPayload {
  employeeRoleAssignmentId: number
  ecYear: number
  ecMonth: number
  ecDay: number
  // Optional standby window (ISO). Omit for a whole-day reservation.
  startTime?: string | null
  endTime?: string | null
  // Optional program to assign the reserved cameraman to (see create).
  scheduleEntryId?: number | null
  // Optional location the cameraman is set aside at (see create).
  locationId?: number | null
  notes?: string | null
}
export const updateCameramanReservation = (
  id: number,
  data: UpdateCameramanReservationPayload,
) => put<CameramanReservation[]>(`/cameramanreservations/${id}`, data)
export const cancelCameramanReservation = (id: number, reason?: string) =>
  del<void>(`/cameramanreservations/${id}`, { reason: reason || null })

// SchedulePersonnel
export const getSchedulePersonnel = () =>
  get<SchedulePersonnel[]>('/schedulepersonnel')
export const createSchedulePersonnel = (data: object) =>
  post<SchedulePersonnel>('/schedulepersonnel', data)
export const deleteSchedulePersonnel = (id: number) =>
  del<void>(`/schedulepersonnel/${id}`)

// Auth
export interface AuthUser {
  id: string
  email: string | null
  fullName: string
  employeeId: number | null
  workRoles?: number[]
  roles: string[]
}
export interface LoginResponse {
  token: string
  user: AuthUser
}
export const login = (email: string, password: string) =>
  post<LoginResponse>('/auth/login', { email, password })
export const register = (data: {
  email: string
  password: string
  fullName: string
  employeeCode?: string
}) => post<{ message: string }>('/auth/register', data)
export const getMe = () => get<AuthUser>('/auth/me')

// Users (admin-managed accounts)
export interface AppUser {
  id: string
  email: string | null
  fullName: string
  phoneNumber: string | null
  employeeId: number | null
  employeeCode: string | null
  roles: string[]
  workRoles: number[]
  isActive: boolean
  hasScheduleAssignments: boolean
}
export interface CreateUserPayload {
  email: string
  fullName: string
  phoneNumber?: string
  employeeCode?: string
  roles?: string[]
  workRoles?: number[]
  password?: string
}
export interface UpdateUserPayload {
  fullName: string
  phoneNumber?: string
  employeeCode?: string
  roles?: string[]
  workRoles?: number[]
  isActive: boolean
}
export interface CreateUserResponse {
  user: AppUser
  generatedPassword: string | null
}
export interface RegenerateUserPasswordResponse {
  generatedPassword: string
}
export const getUsers = () => get<AppUser[]>('/users')
export const getUserRoles = () => get<string[]>('/users/roles')
export const getUnlinkedEmployees = () =>
  get<Employee[]>('/users/unlinked-employees')
export interface EmployeeLinkIssue {
  employeeId: number
  emails: (string | null)[]
}
export const getEmployeeLinkIssues = () =>
  get<EmployeeLinkIssue[]>('/users/link-issues')
export const createUser = (data: CreateUserPayload) =>
  post<CreateUserResponse>('/users', data)
export const updateUser = (id: string, data: UpdateUserPayload) =>
  put<AppUser>(`/users/${id}`, data)
export const deleteUser = (id: string) => del<void>(`/users/${id}`)
export const regenerateUserPassword = (id: string) =>
  post<RegenerateUserPasswordResponse>(`/users/${id}/regenerate-password`, {})

// ScheduleRevisions
export interface ScheduleRevision {
  id: number
  scheduleId: number
  changedBy: string
  changeReason: string | null
  changedAt: string
}
export const getScheduleRevisions = (scheduleId?: number) =>
  get<ScheduleRevision[]>(
    `/schedulerevisions${scheduleId ? `?scheduleId=${scheduleId}` : ''}`,
  )

// AuditLogs
export interface AuditLog {
  id: number
  entityType: string
  entityId: number
  action: string
  performedBy: string
  details: string | null
  performedAt: string
}
export const getAuditLogs = (entityType?: string, entityId?: number) => {
  const params = new URLSearchParams()
  if (entityType) params.set('entityType', entityType)
  if (entityId) params.set('entityId', String(entityId))
  const q = params.toString()
  return get<AuditLog[]>(`/auditlogs${q ? `?${q}` : ''}`)
}

// Approvals
export const getApprovals = () => get<Approval[]>('/approvals')
export const createApproval = (data: object) =>
  post<Approval>('/approvals', data)

// Announcements
export const getActiveAnnouncements = () => get<Announcement[]>('/announcements')
export const getAllAnnouncements = () => get<Announcement[]>('/announcements/all')
export const getAnnouncement = (id: number) => get<Announcement>(`/announcements/${id}`)
export const createAnnouncement = (data: AnnouncementCreate) =>
  post<Announcement>('/announcements', data)
export const updateAnnouncement = (id: number, data: AnnouncementUpdate) =>
  put<void>(`/announcements/${id}`, data)
export const deleteAnnouncement = (id: number) => del<void>(`/announcements/${id}`)
export const deleteApproval = (id: number) => del<void>(`/approvals/${id}`)
