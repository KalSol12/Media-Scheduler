import { ScheduleStatus } from '../api/types'

export const statusKey: Record<number, string> = {
  [ScheduleStatus.Draft]: 'status.draft',
  [ScheduleStatus.Pending]: 'status.pending',
  [ScheduleStatus.Approved]: 'status.approved',
  [ScheduleStatus.Rejected]: 'status.rejected',
  [ScheduleStatus.Withdrawn]: 'status.withdrawn',
  [ScheduleStatus.ChangesRequested]: 'status.changesRequested',
}

export const statusLabel = (
  status: number,
  t: (key: string) => string,
): string => (statusKey[status] ? t(statusKey[status]) : String(status))
