'use client';

import { useEffect, useState } from 'react';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { listDealerships, selectDealership, type Dealership } from '@/features/owner-portfolio/api';
import {
  ACTIVE_UNIT_CHANGED_EVENT,
  isExplicitPortfolioAll,
  isOwnerRole,
  readActiveUnitId,
  writeActiveUnitId,
} from '@/lib/auth/roles';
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
 * Local checkout wins immediately so Portfolio Health and Branches stay in sync
 * before the dealerships list refetches.
 */
export function resolveActiveBranchId(
  locations: Dealership[] | undefined,
): string | null {
  if (!locations?.length) return null;
  if (isExplicitPortfolioAll()) return null;
  const stored = readActiveUnitId();
  if (stored && locations.some((d) => d.id === stored)) return stored;
  return locations.find((d) => d.is_active)?.id ?? null;
}

export function useOwnerActiveBranch() {
  const query = useOwnerDealerships();
  const [, setEpoch] = useState(0);

  useEffect(() => {
    const bump = () => setEpoch((n) => n + 1);
    window.addEventListener(ACTIVE_UNIT_CHANGED_EVENT, bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener(ACTIVE_UNIT_CHANGED_EVENT, bump);
      window.removeEventListener('storage', bump);
    };
  }, []);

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
  'owner-invitations',
  'owner-store-report',
  'owner-briefing',
  'owner-training-dna',
  'owner-settings-admin',
  'owner-people-readiness',
  'owner-coaching-actions',
  'owner-cost-analysis',
] as const;

/** Same checkout as Branches “Continue in this branch”: persist unit, then reload scoped queries. */
export async function persistOwnerBranchSelection(
  qc: QueryClient,
  id: string | null,
) {
  const res = await selectDealership(id);
  if (res.error) throw new Error(res.error);
  writeActiveUnitId(id);
  await Promise.all(
    OWNER_BRANCH_SCOPED_QUERY_PREFIXES.map((key) => qc.invalidateQueries({ queryKey: [key] })),
  );
  return id;
}
