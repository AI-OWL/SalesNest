/** Call length for recent-session rows (API often sends `0` when `duration_seconds` was never persisted). */

export interface RecentSessionDurationInput {
  status?: string
  duration_seconds?: number
  duration?: number
  started_at?: string
  created_at?: string
  completed_at?: string | null
}

export function formatCallDurationMmSs(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function secondsBetween(isoStart?: string, isoEnd?: string): number | null {
  if (!isoStart || !isoEnd) return null
  const t0 = new Date(isoStart).getTime()
  const t1 = new Date(isoEnd).getTime()
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) return null
  const d = Math.round((t1 - t0) / 1000)
  return d > 0 ? d : null
}

export function recentSessionDurationSeconds(s: RecentSessionDurationInput): number {
  const raw = s.duration_seconds ?? s.duration
  if (typeof raw === 'number' && raw > 0) return raw

  const start = s.started_at ?? s.created_at
  if (s.status === 'completed') {
    const fromTs = secondsBetween(start, s.completed_at ?? undefined)
    if (fromTs != null) return fromTs
  } else if (start) {
    const fromTs = secondsBetween(start, new Date().toISOString())
    if (fromTs != null) return fromTs
  }

  return 0
}

export function recentSessionDurationLabel(s: RecentSessionDurationInput): string {
  const secs = recentSessionDurationSeconds(s)
  if (secs <= 0) return '·'
  return formatCallDurationMmSs(secs)
}
