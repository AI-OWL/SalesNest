import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';

/** KPI metric tiles — aligned with workspace `KPI_TILE_SURFACE` (light paper, dark `--s3` slab). */
export const REP_ANALYTICS_KPI_TILE_CLASS = cn(
  'isolate flex min-h-[132px] min-w-0 flex-col overflow-hidden',
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]',
  'shadow-[0_1px_2px_rgba(16,24,40,0.04)]',
  'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
  'transition-[transform,border-color,box-shadow] duration-200',
  'motion-safe:hover:-translate-y-px',
  'hover:border-[color:rgba(16,24,40,0.16)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)]',
  'dark:hover:border-[color:rgba(255,255,255,0.18)] dark:hover:shadow-[0_4px_18px_rgba(0,0,0,0.35)]',
);

/** Analytics cards — same surface as admin analytics panels. */
export const REP_ANALYTICS_CARD_SURFACE = ENTERPRISE_SURFACE_STATIC;

/** Card padding shared with admin analytics panels (`ADMIN_DENSE_PANEL`). */
export const REP_ANALYTICS_CARD_PAD = 'p-5 sm:p-6';

/** Inset panel inside a larger analytics card (e.g. live coach playbook). */
export const REP_ANALYTICS_INSET_CARD_CLASS = cn(
  'rounded-xl border border-[color:var(--line2)]',
  'bg-[color:var(--s2)]/90 dark:bg-[color:var(--s3)]/50',
);

/** Large section shelf behind skill snapshot grids. */
export const REP_ANALYTICS_SECTION_SHELF_CLASS = cn(
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
  'shadow-[0_1px_2px_rgba(16,24,40,0.04)]',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s2)]/55 dark:shadow-none',
);

/** Delta / comparison chips on KPI tiles. */
export const REP_ANALYTICS_DELTA_PILL_CLASS = cn(
  'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-sn-xs font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
  'bg-[color:var(--s4)] text-[color:var(--t2)]',
  'dark:bg-white/[0.06]',
);

/** Primary action on the rep analytics page. */
export const REP_ANALYTICS_PRIMARY_BTN_CLASS = cn(
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sn-xs font-semibold text-white',
  'bg-[color:var(--blue)] transition-colors hover:bg-[color:var(--blue-h)]',
);

/** Selected menu / chip state. */
export const REP_ANALYTICS_SELECTED_CLASS =
  'bg-[color:var(--bt)] font-semibold text-[color:var(--blue)]';

/** Secondary outline button on analytics headers. */
export const REP_ANALYTICS_OUTLINE_BTN_CLASS = cn(
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-xs font-semibold text-[color:var(--t1)]',
  'transition-colors hover:border-[color:rgba(16,24,40,0.16)] hover:bg-[color:var(--s2)]',
  'dark:bg-[color:var(--s2)] dark:hover:border-[color:rgba(255,255,255,0.14)] dark:hover:bg-[color:var(--s3)]',
);

/** Shared spacing + surface tokens for rep analytics panels. */
export const repAnalyticsUi = {
  sectionLabel:
    'text-sn-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]',
  sectionGap: 'space-y-6',
  kpiGrid: 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4',
  kpiTile: REP_ANALYTICS_KPI_TILE_CLASS,
  panel: 'overflow-hidden rounded-2xl bg-[color:var(--s2)]/16',
  panelSection: 'px-5 py-5 sm:px-6 sm:py-6',
  subPanel: cn(
    'rounded-xl px-4 py-4',
    'bg-[color:var(--s2)]/80 dark:bg-[color:var(--s3)]/50',
  ),
  divider: 'h-px bg-[color:var(--line)]',
  dividerVertical: 'hidden w-px self-stretch bg-[color:var(--line)] lg:block',
  interactive:
    'outline-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--t3)]/50',
  selectedTile: 'bg-[color:var(--s3)]',
  idleTile: cn(
    'bg-[color:var(--s2)]/90 hover:bg-[color:var(--s2)]',
    'dark:bg-[color:var(--s3)]/55 dark:hover:bg-[color:var(--s3)]/75',
  ),
} as const;

export function repSectionTitle(className?: string) {
  return cn(repAnalyticsUi.sectionLabel, className);
}
