/**
 * Shared `/api/training/sessions` fetch for React Query (sessions page + AppShell warm cache).
 */
import { authFetch } from '@/lib/api/authFetch'

/** Hide preview/cancel ghosts and abandoned rows; keep real scored or in-flight analysis. */
export function isPracticeHistoryRow(row: Record<string, unknown>): boolean {
  const status = String(row.status ?? '').toLowerCase()
  if (status === 'abandoned') return false
  const scoreRaw = row.overall_score ?? row.score
  const hasScore =
    typeof scoreRaw === 'number'
      ? Number.isFinite(scoreRaw)
      : typeof scoreRaw === 'string' && Number.isFinite(Number(scoreRaw))
  const duration = typeof row.duration_seconds === 'number' ? row.duration_seconds : 0
  if (!hasScore && duration <= 0) return false
  return true
}

/** Normalize list payload whether the API returns a raw array or a wrapped object. */
export function normalizeSessionsPayload(raw: unknown): Record<string, unknown>[] {
  let list: Record<string, unknown>[] = []
  if (Array.isArray(raw)) list = raw as Record<string, unknown>[]
  else if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    if (Array.isArray(o.sessions)) list = o.sessions as Record<string, unknown>[]
    else if (Array.isArray(o.items)) list = o.items as Record<string, unknown>[]
    else if (Array.isArray(o.data)) list = o.data as Record<string, unknown>[]
  }
  return list.filter(isPracticeHistoryRow)
}

export async function fetchTrainingSessionsList(signal?: AbortSignal): Promise<Record<string, unknown>[]> {
  const mergedSignal =
    signal && typeof AbortSignal !== 'undefined' && 'any' in AbortSignal
      ? AbortSignal.any([signal, AbortSignal.timeout(60_000)])
      : signal
  const listRes = await authFetch<unknown>('/api/training/sessions', { signal: mergedSignal })
  if (listRes.error || listRes.data == null) {
    throw new Error(listRes.error || 'Failed to fetch sessions')
  }
  return normalizeSessionsPayload(listRes.data)
}
