/**
 * URL-synced analytics filter state (tab, range, compare, team, granularity).
 * Keeps refresh/share links stable.
 */

import type {
  AnalyticsCalendarPreset,
  AnalyticsCompareMode,
  AnalyticsDateRange,
  AnalyticsPresetDays,
} from '@/lib/analytics/analyticsDateRange';
import type { AdminAnalyticsSection } from '@/store/adminAnalyticsStore';

export type AnalyticsGranularity = 'day' | 'week' | 'month';

/** Admin Team Analytics is the default Analytics landing (mockup IA). */
export const PRIMARY_ANALYTICS_TABS = [
  { id: 'team' as const, label: 'Team' },
  { id: 'courses' as const, label: 'Courses' },
  { id: 'training-calls' as const, label: 'Training Calls' },
  { id: 'voice-delivery' as const, label: 'Voice Delivery' },
];

/** Skills / Practice / Sales — primary chrome when viewing Team Analytics. */
export const TEAM_ANALYTICS_PRIMARY_TABS = [
  { id: 'skills' as const, label: 'Skills & improvement' },
  { id: 'practice' as const, label: 'Practice & completion' },
  { id: 'sales' as const, label: 'Sales results' },
] as const;

export const SECONDARY_ANALYTICS_SECTIONS = [
  { id: 'courses' as const, label: 'Courses' },
  { id: 'training-calls' as const, label: 'Training Calls' },
  { id: 'voice-delivery' as const, label: 'Voice Delivery' },
  { id: 'crm' as const, label: 'CRM and integrations' },
  { id: 'onboarding' as const, label: 'Onboarding and DNA' },
];

/** Inner Team Analytics views. Missing or unknown values stay on skills. */
export const TEAM_ANALYTICS_TAB_IDS = ['skills', 'practice', 'sales'] as const;
export type TeamAnalyticsTabId = (typeof TEAM_ANALYTICS_TAB_IDS)[number];

export function parseTeamTabFromSearchParams(params: SearchParamsLike): TeamAnalyticsTabId {
  const raw = params.get('teamTab');
  if (raw === 'skills' || raw === 'practice' || raw === 'sales') return raw;
  return 'skills';
}

/** Map legacy + new section ids to store section ids. Bare /analytics → Team Analytics. */
export function normalizeAnalyticsSection(raw: string | null): AdminAnalyticsSection {
  if (!raw) return 'team';
  if (raw === 'voice') return 'voice-delivery';
  if (raw === 'training-calls' || raw === 'voice-delivery') return raw;
  if (raw === 'courses' || raw === 'team' || raw === 'crm' || raw === 'onboarding') {
    return raw;
  }
  return 'team';
}

type SearchParamsLike = { get(name: string): string | null };

export function parseRangeFromSearchParams(params: SearchParamsLike): AnalyticsDateRange | null {
  const calendar = params.get('range');
  if (
    calendar === 'today' ||
    calendar === 'yesterday' ||
    calendar === 'this_week' ||
    calendar === 'this_month' ||
    calendar === 'last_30_days'
  ) {
    return { mode: 'calendar', preset: calendar as AnalyticsCalendarPreset };
  }
  const start = params.get('start_date');
  const end = params.get('end_date');
  if (start && end) return { mode: 'custom', start, end };
  const daysRaw = params.get('range_days');
  if (daysRaw) {
    const days = Number(daysRaw);
    if (days === 7 || days === 30 || days === 90 || days === 1) {
      return { mode: 'preset', days: days as AnalyticsPresetDays };
    }
  }
  return null;
}

export function parseCompareFromSearchParams(params: SearchParamsLike): AnalyticsCompareMode | null {
  const raw = params.get('compare');
  if (raw === 'prior_period' || raw === 'prior_month' || raw === 'prior_quarter' || raw === 'none') {
    return raw;
  }
  return null;
}

export function parseGranularityFromSearchParams(params: SearchParamsLike): AnalyticsGranularity | null {
  const raw = params.get('granularity');
  if (raw === 'day' || raw === 'week' || raw === 'month') return raw;
  return null;
}

export function buildAnalyticsSearchParams(input: {
  section: AdminAnalyticsSection;
  dateRange: AnalyticsDateRange;
  compareMode: AnalyticsCompareMode;
  teamId?: string;
  granularity?: AnalyticsGranularity | null;
  /** Written only for the Team section. Omitted values default to skills. */
  teamTab?: TeamAnalyticsTabId | null;
}): URLSearchParams {
  const params = new URLSearchParams();
  params.set('section', input.section);
  if (input.dateRange.mode === 'preset') {
    params.set('range_days', String(input.dateRange.days));
  } else if (input.dateRange.mode === 'calendar') {
    params.set('range', input.dateRange.preset);
  } else if (input.dateRange.mode === 'custom') {
    params.set('start_date', input.dateRange.start);
    params.set('end_date', input.dateRange.end);
  } else {
    params.set('range_days', '3650');
  }
  if (input.compareMode && input.compareMode !== 'prior_period') {
    params.set('compare', input.compareMode);
  } else if (input.compareMode === 'prior_period') {
    params.set('compare', 'prior_period');
  }
  if (input.teamId && input.teamId !== 'all') {
    params.set('team', input.teamId);
  }
  if (input.granularity) {
    params.set('granularity', input.granularity);
  }
  if (input.section === 'team') {
    params.set('teamTab', input.teamTab ?? 'skills');
  }
  return params;
}
