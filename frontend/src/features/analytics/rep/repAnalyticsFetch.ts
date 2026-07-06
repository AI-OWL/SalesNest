import {
  analyticsRangeQueryKey,
  analyticsRangeQueryString,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';

export function repAnalyticsUrl(path: string, range: AnalyticsDateRange): string {
  const qs = analyticsRangeQueryString(range);
  return path.includes('?') ? `${path}&${qs}` : `${path}?${qs}`;
}

export function repAnalyticsQueryKey(base: string, userId: string | undefined, range: AnalyticsDateRange): string[] {
  return [base, userId ?? '', analyticsRangeQueryKey(range)];
}
