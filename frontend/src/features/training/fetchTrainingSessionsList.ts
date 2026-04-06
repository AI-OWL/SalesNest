/**
 * Shared `/api/training/sessions` fetch for React Query (sessions page + AppShell warm cache).
 */
import { authFetch } from '@/lib/api/authFetch'

/** Normalize list payload whether the API returns a raw array or a wrapped object. */
export function normalizeSessionsPayload(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[]
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    if (Array.isArray(o.sessions)) return o.sessions as Record<string, unknown>[]
    if (Array.isArray(o.items)) return o.items as Record<string, unknown>[]
    if (Array.isArray(o.data)) return o.data as Record<string, unknown>[]
  }
  return []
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
