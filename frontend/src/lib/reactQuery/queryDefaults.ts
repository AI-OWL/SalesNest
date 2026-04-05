/**
 * Central stale / gc defaults so authenticated data fetches stay predictable
 * and we avoid duplicate traffic where freshness is not critical.
 */
export const queryStale = {
  /** User-specific dashboard aggregate */
  dashboard: 30_000,
  /** Lists that can change (sessions, notifications) */
  liveList: 30_000,
  /** Semi-static reference data */
  reference: 5 * 60_000,
  /** Rarely changing (personas catalog, static config) */
  static: 10 * 60_000,
} as const

export const queryGc = {
  default: 5 * 60_000,
  long: 15 * 60_000,
} as const

export const defaultQueryClientOptions = {
  queries: {
    staleTime: queryStale.reference,
    gcTime: queryGc.long,
    /** Revisit = show cache immediately; explicit invalidation still refetches. */
    refetchOnMount: false,
    retry: 2,
    refetchOnWindowFocus: false,
  },
} as const
