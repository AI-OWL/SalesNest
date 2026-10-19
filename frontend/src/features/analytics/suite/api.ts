import { api } from '@/lib/api/authFetch';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import type {
  AssignmentsResponse,
  ContentHealthResponse,
  EngagementResponse,
  FunnelResponse,
  InsightCardResponse,
  LocationComparisonResponse,
  OutcomeProofResponse,
  RampingResponse,
  SkillGapsResponse,
  SuiteWindow,
  TeamPerformanceResponse,
  ThroughputResponse,
} from './types';

async function unwrap<T>(promise: Promise<{ data: T | null; error: string | null; status: number }>): Promise<T> {
  const res = await promise;
  if (res.error || res.data == null) {
    throw new Error(res.error || `Request failed (${res.status})`);
  }
  return res.data;
}

/** Map the page date-range control onto suite window keys. */
export function suiteWindowFromRange(range: AnalyticsDateRange): SuiteWindow {
  if (range.mode === 'preset') {
    if (range.days === 7) return '7d';
    if (range.days === 90) return '90d';
    return '30d';
  }
  if (range.mode === 'all') return '12m';
  return '30d';
}

function q(window: SuiteWindow): string {
  return `?window=${encodeURIComponent(window)}`;
}

export function fetchInsightCard() {
  return unwrap(api.get<InsightCardResponse>('/api/analytics/insight-card'));
}

export function fetchFunnel(window: SuiteWindow) {
  return unwrap(api.get<FunnelResponse>(`/api/analytics/funnel${q(window)}`));
}

export function fetchTeamPerformance(window: SuiteWindow) {
  return unwrap(api.get<TeamPerformanceResponse>(`/api/analytics/team-performance${q(window)}`));
}

export function fetchRamping(window: SuiteWindow) {
  return unwrap(api.get<RampingResponse>(`/api/analytics/ramping${q(window)}`));
}

export function fetchThroughput(window: SuiteWindow) {
  return unwrap(api.get<ThroughputResponse>(`/api/analytics/throughput${q(window)}`));
}

export function fetchSkillGaps(window: SuiteWindow) {
  return unwrap(api.get<SkillGapsResponse>(`/api/analytics/skill-gaps${q(window)}`));
}

export function fetchOutcomeProof(window: SuiteWindow) {
  return unwrap(api.get<OutcomeProofResponse>(`/api/analytics/outcome-proof${q(window)}`));
}

export function fetchEngagement(window: SuiteWindow) {
  return unwrap(api.get<EngagementResponse>(`/api/analytics/engagement${q(window)}`));
}

export function fetchContentHealth(window: SuiteWindow) {
  return unwrap(api.get<ContentHealthResponse>(`/api/analytics/content-health${q(window)}`));
}

export function fetchAssignments(window: SuiteWindow) {
  return unwrap(api.get<AssignmentsResponse>(`/api/analytics/assignments${q(window)}`));
}

export function fetchLocationComparison(window: SuiteWindow) {
  return unwrap(api.get<LocationComparisonResponse>(`/api/analytics/location-comparison${q(window)}`));
}
