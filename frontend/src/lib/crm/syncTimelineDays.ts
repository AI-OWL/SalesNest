import type { CRMConnection } from '@/types'

export const CRM_SYNC_TIMELINE_MIN_DAYS = 7
export const CRM_SYNC_TIMELINE_MAX_DAYS = 730
export const CRM_SYNC_TIMELINE_DEFAULT_DAYS = 90

export const CRM_SYNC_TIMELINE_PRESETS = [30, 60, 90, 180, 365] as const

export function resolveSyncTimelineDays(connection?: CRMConnection | null): number {
  const raw = connection?.sync_timeline_days
  if (raw == null || Number.isNaN(raw)) return CRM_SYNC_TIMELINE_DEFAULT_DAYS
  return Math.min(CRM_SYNC_TIMELINE_MAX_DAYS, Math.max(CRM_SYNC_TIMELINE_MIN_DAYS, Math.round(raw)))
}

export function clampSyncTimelineDays(value: number): number {
  if (Number.isNaN(value)) return CRM_SYNC_TIMELINE_DEFAULT_DAYS
  return Math.min(CRM_SYNC_TIMELINE_MAX_DAYS, Math.max(CRM_SYNC_TIMELINE_MIN_DAYS, Math.round(value)))
}

export function formatSyncTimelineLabel(days: number): string {
  if (days >= 365 && days % 365 === 0) {
    const years = days / 365
    return years === 1 ? '1 year' : `${years} years`
  }
  return `${days} days`
}
