/** Top-level owner portfolio analytics areas (`?area=`). Some areas use `?section=` for sub-views. */

export const OWNER_ANALYTICS_AREAS = [
  { id: 'people' as const, label: 'People Readiness' },
  { id: 'benchmarking' as const, label: 'Benchmarking' },
  { id: 'leaderboards' as const, label: 'Leaderboards' },
  { id: 'coaching' as const, label: 'Coaching & Actions' },
  { id: 'cost' as const, label: 'Cost Analysis' },
] as const;

export type OwnerAnalyticsArea = (typeof OWNER_ANALYTICS_AREAS)[number]['id'];

const OWNER_AREA_IDS = new Set(OWNER_ANALYTICS_AREAS.map((t) => t.id));

/** Legacy `/owner/*` paths → analytics hub area id. */
export const OWNER_ANALYTICS_LEGACY_PATH_TO_AREA: Record<string, OwnerAnalyticsArea> = {
  '/owner/people': 'people',
  '/owner/benchmarking': 'benchmarking',
  '/owner/leaderboards': 'leaderboards',
  '/owner/coaching': 'coaching',
  '/owner/cost-analysis': 'cost',
};

export function normalizeOwnerAnalyticsArea(raw: string | null): OwnerAnalyticsArea {
  if (raw && OWNER_AREA_IDS.has(raw as OwnerAnalyticsArea)) {
    return raw as OwnerAnalyticsArea;
  }
  return 'people';
}

export function ownerAnalyticsHref(area: OwnerAnalyticsArea = 'people'): string {
  return `/owner/analytics?area=${area}`;
}

export function isOwnerPortfolioAnalyticsPath(pathname: string): boolean {
  const path = pathname.split('?')[0] ?? pathname;
  if (path === '/owner/analytics' || path.startsWith('/owner/analytics/')) return true;
  return path in OWNER_ANALYTICS_LEGACY_PATH_TO_AREA;
}
