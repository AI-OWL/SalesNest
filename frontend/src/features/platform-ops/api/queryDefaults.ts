import type { UseQueryOptions } from '@tanstack/react-query';

/** Shared TanStack defaults for platform-ops pages — avoid refetch storms after login. */
export const OPS_STALE_MS = 120_000;
export const OPS_GC_MS = 10 * 60_000;

export const opsQueryDefaults = {
  staleTime: OPS_STALE_MS,
  gcTime: OPS_GC_MS,
  refetchOnWindowFocus: false,
  refetchOnReconnect: true,
  retry: 1,
} as const satisfies Partial<UseQueryOptions>;

export const overviewQueryKey = ['platform-ops', 'dashboard', 'overview'] as const;
export const commandCenterOverviewQueryKey = (range: string) =>
  ['platform-ops', 'command-center', 'overview', range] as const;
export const commandCenterDetailQueryKey = (key: string, range: string) =>
  ['platform-ops', 'command-center', 'detail', key, range] as const;
export const clientsQueryKey = (page = 1, limit = 50) =>
  ['platform-ops', 'clients', { page, limit }] as const;
