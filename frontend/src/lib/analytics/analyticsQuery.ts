import type { QueryClient } from '@tanstack/react-query';
import {
  fetchAnalyticsOverview,
  fetchAnalyticsSearchableMembers,
  fetchMemberAnalyticsSlice,
  type AnalyticsOverviewPayload,
  type AnalyticsSearchableMemberRow,
  type MemberAnalyticsSlicePayload,
} from '@/features/hatch-admin/api';

/** Team overview — safe to keep warm across navigations. */
export const ANALYTICS_OVERVIEW_STALE_MS = 90_000;
/** Searchable roster — independent of heavy overview payload. */
export const ANALYTICS_MEMBERS_STALE_MS = 120_000;
/** Member drill-down — shorter TTL while coaching. */
export const ANALYTICS_MEMBER_STALE_MS = 60_000;

export type AnalyticsRangeDays = 7 | 30 | 90;

export function analyticsOverviewQueryKey(rangeDays: AnalyticsRangeDays = 30) {
  return ['analytics-overview', rangeDays] as const;
}

export function analyticsMemberQueryKey(userId: string, rangeDays: AnalyticsRangeDays = 30) {
  return ['analytics-member', userId, rangeDays] as const;
}

export function analyticsSearchableMembersQueryKey() {
  return ['analytics-searchable-members'] as const;
}

export async function loadAnalyticsOverview(rangeDays: AnalyticsRangeDays): Promise<AnalyticsOverviewPayload> {
  const res = await fetchAnalyticsOverview(rangeDays);
  if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load analytics');
  return res.data;
}

export async function loadAnalyticsSearchableMembers(): Promise<AnalyticsSearchableMemberRow[]> {
  const res = await fetchAnalyticsSearchableMembers();
  if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load team members');
  return res.data.members ?? [];
}

export async function loadMemberAnalyticsSlice(
  userId: string,
  rangeDays: AnalyticsRangeDays,
): Promise<MemberAnalyticsSlicePayload> {
  const res = await fetchMemberAnalyticsSlice(userId, rangeDays);
  if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load member analytics');
  return res.data;
}

export function prefetchAnalyticsOverview(
  queryClient: QueryClient,
  rangeDays: AnalyticsRangeDays = 30,
) {
  return queryClient.prefetchQuery({
    queryKey: analyticsOverviewQueryKey(rangeDays),
    queryFn: () => loadAnalyticsOverview(rangeDays),
    staleTime: ANALYTICS_OVERVIEW_STALE_MS,
  });
}

export function prefetchAnalyticsSearchableMembers(queryClient: QueryClient) {
  return queryClient.prefetchQuery({
    queryKey: analyticsSearchableMembersQueryKey(),
    queryFn: loadAnalyticsSearchableMembers,
    staleTime: ANALYTICS_MEMBERS_STALE_MS,
  });
}

export function prefetchMemberAnalyticsSlice(
  queryClient: QueryClient,
  userId: string,
  rangeDays: AnalyticsRangeDays = 30,
) {
  return queryClient.prefetchQuery({
    queryKey: analyticsMemberQueryKey(userId, rangeDays),
    queryFn: () => loadMemberAnalyticsSlice(userId, rangeDays),
    staleTime: ANALYTICS_MEMBER_STALE_MS,
  });
}
