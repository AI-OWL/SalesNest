import type { QueryClient } from '@tanstack/react-query';
import {
  fetchAnalyticsOverview,
  fetchAnalyticsSearchableMembers,
  fetchMemberAnalyticsSlice,
  type AnalyticsOverviewPayload,
  type AnalyticsSearchableMemberRow,
  type MemberAnalyticsSlicePayload,
} from '@/features/hatch-admin/api';
import {
  analyticsRangeQueryKey,
  DEFAULT_ANALYTICS_DATE_RANGE,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';

/** Team overview — safe to keep warm across navigations. */
export const ANALYTICS_OVERVIEW_STALE_MS = 5 * 60_000;
/** Searchable roster — independent of heavy overview payload. */
export const ANALYTICS_MEMBERS_STALE_MS = 5 * 60_000;
/** Member drill-down — keep warm so back-nav does not refetch. */
export const ANALYTICS_MEMBER_STALE_MS = 5 * 60_000;

/** @deprecated Use AnalyticsDateRange */
export type AnalyticsRangeDays = 7 | 30 | 90;

export function analyticsOverviewQueryKey(range: AnalyticsDateRange = DEFAULT_ANALYTICS_DATE_RANGE) {
  return ['analytics-overview', analyticsRangeQueryKey(range)] as const;
}

export function analyticsMemberQueryKey(userId: string, range: AnalyticsDateRange = DEFAULT_ANALYTICS_DATE_RANGE) {
  return ['analytics-member', userId, analyticsRangeQueryKey(range)] as const;
}

export function analyticsSearchableMembersQueryKey() {
  return ['analytics-searchable-members'] as const;
}

export async function loadAnalyticsOverview(range: AnalyticsDateRange): Promise<AnalyticsOverviewPayload> {
  const res = await fetchAnalyticsOverview(range);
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
  range: AnalyticsDateRange,
): Promise<MemberAnalyticsSlicePayload> {
  const res = await fetchMemberAnalyticsSlice(userId, range);
  if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load member analytics');
  return res.data;
}

export function prefetchAnalyticsOverview(
  queryClient: QueryClient,
  range: AnalyticsDateRange = DEFAULT_ANALYTICS_DATE_RANGE,
) {
  return queryClient.prefetchQuery({
    queryKey: analyticsOverviewQueryKey(range),
    queryFn: () => loadAnalyticsOverview(range),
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
  range: AnalyticsDateRange = DEFAULT_ANALYTICS_DATE_RANGE,
) {
  return queryClient.prefetchQuery({
    queryKey: analyticsMemberQueryKey(userId, range),
    queryFn: () => loadMemberAnalyticsSlice(userId, range),
    staleTime: ANALYTICS_MEMBER_STALE_MS,
  });
}
