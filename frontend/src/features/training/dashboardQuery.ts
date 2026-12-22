import type { QueryClient, QueryKey } from '@tanstack/react-query'

/** Prefix for `useQuery({ queryKey: ['training-dashboard', userId] })` — invalidate all users with this prefix. */
export const TRAINING_DASHBOARD_QUERY_PREFIX = ['training-dashboard'] as const

/** Align prefetch, `useQuery` on home, and cache policy — ~1 min so revisits + window focus stay fresh. */
export const TRAINING_DASHBOARD_STALE_MS = 60_000

/** Full sessions table — same TTL as dashboard for snappy /sessions return visits. */
export const TRAINING_SESSIONS_LIST_STALE_MS = 60_000

/** Training hub recent rows — matches dashboard warm-cache. */
export const RECENT_TRAINING_SESSIONS_STALE_MS = 60_000

export function trainingDashboardQueryKey(userId: string | undefined): QueryKey {
  return [...TRAINING_DASHBOARD_QUERY_PREFIX, userId]
}

/** Full sessions table on `/sessions` — invalidate with dashboard when training data changes. */
export const TRAINING_SESSIONS_LIST_QUERY_PREFIX = ['training-sessions-list'] as const

export function trainingSessionsListQueryKey(userId: string | undefined): QueryKey {
  return [...TRAINING_SESSIONS_LIST_QUERY_PREFIX, userId]
}

let queryClientRef: QueryClient | null = null

export function registerTrainingDashboardQueryClient(client: QueryClient | null) {
  queryClientRef = client
}

/** Call after training scores, session lifecycle changes, or gamification refresh so home and `/sessions` stay consistent. */
/** Training hub `/training` recent list — keep in sync when sessions change. */
export const RECENT_TRAINING_SESSIONS_QUERY_PREFIX = ['recent-sessions'] as const

/** Rows shown in Training hub “Recent sessions” strip. */
export const TRAINING_HUB_RECENT_SESSIONS_LIMIT = 5

/** Fetched for coach insights + recent list (same query key; slice UI to RECENT limit). */
export const TRAINING_HUB_COACH_SESSIONS_LIMIT = 40

export function invalidateTrainingDashboard() {
  if (!queryClientRef) return Promise.resolve()
  return Promise.all([
    queryClientRef.invalidateQueries({ queryKey: [...TRAINING_DASHBOARD_QUERY_PREFIX] }),
    queryClientRef.invalidateQueries({ queryKey: [...TRAINING_SESSIONS_LIST_QUERY_PREFIX] }),
    queryClientRef.invalidateQueries({ queryKey: [...RECENT_TRAINING_SESSIONS_QUERY_PREFIX] }),
    // Propagate updated scores immediately across Teams, Leaderboards, Gamification, and Analytics
    queryClientRef.invalidateQueries({
      predicate: (query) => {
        const head = String(query.queryKey[0] ?? '').toLowerCase()
        return (
          head.includes('team') ||
          head.includes('leader') ||
          head.includes('gamif') ||
          head.includes('analytic') ||
          head.includes('score') ||
          head.includes('rep-') ||
          head.includes('org-') ||
          head.includes('hatch')
        )
      },
    }),
  ])
}
