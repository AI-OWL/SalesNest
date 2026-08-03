import { cn } from '@/lib/utils';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';

/**
 * Grafana-inspired analytics chrome — flat panels, hairline rules, quiet type.
 * Uses SalesNest tokens only (no Grafana orange / foreign fonts).
 */

export const ANALYTICS_PAGE_TYPOGRAPHY =
  'antialiased [font-family:var(--font-inter),system-ui,sans-serif] text-[color:var(--t1)]';

export const ANALYTICS_MAIN_SCROLL_CLASS = cn(
  'sn-scrollbar-none mx-auto flex min-h-0 w-full flex-1 flex-col gap-6 overflow-y-auto px-5 pb-10 pt-6 sm:px-7 sm:pb-12 sm:pt-7 lg:gap-7',
  WORKSPACE_CONTENT_MAX,
);

/** Flat panel — hairline border, no heavy shadow / hover lift. */
export const ANALYTICS_SURFACE_PANEL = cn(
  'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]',
);

export const ANALYTICS_SURFACE_KPI = cn(
  'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]',
);

export const ANALYTICS_TITLE_CLASS =
  'text-[clamp(1.6rem,3.2vw,2rem)] font-semibold tracking-[-0.03em] text-[color:var(--t1)]';

export const ANALYTICS_SUBTITLE_CLASS =
  'mt-1.5 max-w-[56ch] text-[14px] leading-relaxed text-[color:var(--t3)]';

export const ANALYTICS_TOOLBAR_BTN_CLASS = cn(
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[color:var(--line2)]',
  'bg-[color:var(--s2)] px-3 text-[12px] font-medium text-[color:var(--t1)]',
  'transition-colors hover:bg-[color:var(--s3)] disabled:cursor-not-allowed disabled:opacity-50',
);
