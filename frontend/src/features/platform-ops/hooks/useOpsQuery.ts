'use client';

import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { useAuthReadyForApi } from '@/lib/auth/useAuthReadyForApi';
import { opsQueryDefaults } from '@/features/platform-ops/api/queryDefaults';

/**
 * Ops queries wait until JWT + profile are ready, then use shared staleTime
 * so login → /ops and nav between ops pages do not hammer the API.
 */
export function useOpsQuery<TData>(
  options: Omit<UseQueryOptions<TData, Error>, 'enabled'> & {
    enabled?: boolean;
  },
) {
  const authReady = useAuthReadyForApi();
  const { enabled = true, ...rest } = options;
  return useQuery<TData, Error>({
    ...opsQueryDefaults,
    ...rest,
    enabled: authReady && enabled,
  });
}
