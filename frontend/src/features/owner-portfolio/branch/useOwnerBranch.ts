'use client';

import { useQuery } from '@tanstack/react-query';
import { listDealerships, type Dealership } from '@/features/owner-portfolio/api';
import { isOwnerRole, readActiveUnitId } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';

export const OWNER_DEALERSHIPS_QUERY_KEY = ['owner-dealerships'] as const;

/** Sentinel for portfolio-wide (no branch) selection in the switcher. */
export const PORTFOLIO_ALL_ID = '__portfolio__';

export function useOwnerDealerships(enabled = true) {
  const role = useAuthRole();
  return useQuery({
    queryKey: OWNER_DEALERSHIPS_QUERY_KEY,
    enabled: enabled && isOwnerRole(role),
    queryFn: async () => {
      const res = await listDealerships();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load branches');
      return res.data;
    },
    staleTime: 30_000,
  });
}

/**
 * Resolve the owner's selected branch without inventing a default.
 * Prefers API `is_active`, then localStorage if it still matches a known unit.
 */
export function resolveActiveBranchId(
  locations: Dealership[] | undefined,
): string | null {
  if (!locations?.length) return null;
  const fromApi = locations.find((d) => d.is_active)?.id;
  if (fromApi) return fromApi;
  const stored = readActiveUnitId();
  if (stored && locations.some((d) => d.id === stored)) return stored;
  return null;
}

export function useOwnerActiveBranch() {
  const query = useOwnerDealerships();
  const activeId = resolveActiveBranchId(query.data);
  const active = query.data?.find((d) => d.id === activeId) ?? null;
  return {
    ...query,
    locations: query.data ?? [],
    activeId,
    active,
    hasBranches: (query.data?.length ?? 0) > 0,
    hasSelection: Boolean(activeId),
  };
}

/** Query prefixes to invalidate when the active branch changes. */
export const OWNER_BRANCH_SCOPED_QUERY_PREFIXES = [
  'owner-dealerships',
  'owner-dashboard',
  'owner-overview',
  'owner-managers',
  'owner-store-report',
  'owner-briefing',
  'owner-training-dna',
  'owner-settings-admin',
  'owner-people-readiness',
  'owner-coaching-actions',
  'owner-cost-analysis',
] as const;
