export type RepAnalyticsSection = 'courses' | 'training-calls' | 'voice-delivery';

export const REP_ANALYTICS_PATH = '/hatch/learn/analytics';

export const REP_ANALYTICS_PRIMARY_TABS: { id: RepAnalyticsSection; label: string }[] = [
  { id: 'courses', label: 'Courses' },
  { id: 'training-calls', label: 'Training Calls' },
  { id: 'voice-delivery', label: 'Voice Delivery' },
];

export function repAnalyticsHref(section: RepAnalyticsSection): string {
  return `${REP_ANALYTICS_PATH}?section=${section}`;
}

/** Legacy `voice` → Training Calls. Default tab = Training Calls. */
export function parseRepAnalyticsSection(raw: string | null | undefined): RepAnalyticsSection {
  if (raw === 'courses') return 'courses';
  if (raw === 'voice-delivery') return 'voice-delivery';
  if (raw === 'voice' || raw === 'training-calls') return 'training-calls';
  return 'training-calls';
}

export function repAnalyticsNeedsPracticeData(section: RepAnalyticsSection): boolean {
  return section === 'training-calls' || section === 'voice-delivery';
}
