import type { OwnerAnalyticsArea } from '@/lib/analytics/ownerAnalyticsUrlState';

/** Shared chrome with `/analytics` (admin Team Analytics hub). */
export const OWNER_ANALYTICS_PAGE_CLASS =
  'w-full min-w-0 overflow-x-clip bg-[color:var(--bg)]';

export const OWNER_ANALYTICS_TITLE_CLASS =
  'text-[clamp(1.45rem,2.4vw,1.85rem)] font-semibold leading-[1.2] tracking-[-0.035em] text-[color:var(--t1)]';

export const OWNER_ANALYTICS_SUBTITLE_CLASS =
  'mt-2 max-w-2xl text-sn-sm leading-snug text-[color:var(--t2)]';

export const OWNER_ANALYTICS_PRIMARY_TAB_ROW =
  'flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--line2)]';

export const OWNER_ANALYTICS_TAB_BAR_CLASS = 'flex-wrap gap-x-7 gap-y-1 overflow-x-auto';

export const OWNER_ANALYTICS_BODY_CLASS = 'mt-6 min-w-0 space-y-5 sm:space-y-6';

/** Inner section tabs on each analytics area (embedded in the hub). */
export const OWNER_ANALYTICS_SECTION_TAB_ROW =
  'border-b border-[color:var(--line2)]';

export const OWNER_ANALYTICS_AREA_META: Record<OwnerAnalyticsArea, { title: string }> = {
  people: { title: 'People Readiness' },
  benchmarking: { title: 'Benchmarking' },
  leaderboards: { title: 'Leaderboards' },
  coaching: { title: 'Coaching & Actions' },
  cost: { title: 'Cost Analysis' },
};