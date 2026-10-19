/**
 * Central stale / gc defaults so authenticated data fetches stay predictable
 * and we avoid duplicate traffic where freshness is not critical.
 *
 * Default: warm cache across navigations; pages should paint from cache and
 * only opt into focus/live refresh when the screen is truly real-time.
 */
export const queryStale = {
  /** User-specific dashboard aggregate — keep warm across route changes */
  dashboard: 5 * 60_000,
  /** Lists that can change (sessions, notifications) — still longer than a route hop */
  liveList: 2 * 60_000,
  /** Semi-static reference data */
  reference: 15 * 60_000,
  /** Rarely changing (personas catalog, static config) */
  static: 30 * 60_000,
} as const

export const queryGc = {
  default: 30 * 60_000,
  long: 60 * 60_000,
} as const

export const defaultQueryClientOptions = {
  queries: {
    staleTime: queryStale.dashboard,
    gcTime: queryGc.long,
    /** Cached data renders immediately on route change; no remount refetch storm. */
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  },
} as const
