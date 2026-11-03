export type RepAnalyticsSection = 'voice' | 'courses';

export const REP_ANALYTICS_PATH = '/hatch/learn/analytics';

export function repAnalyticsHref(section: RepAnalyticsSection): string {
  return `${REP_ANALYTICS_PATH}?section=${section}`;
}

export function parseRepAnalyticsSection(raw: string | null | undefined): RepAnalyticsSection {
  if (raw === 'courses') return 'courses';
  return 'voice';
}
