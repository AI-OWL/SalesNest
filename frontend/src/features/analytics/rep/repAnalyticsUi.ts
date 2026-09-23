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

/** Nested analytics cards (skill breakdown, deep-dive panels). */
export const REP_ANALYTICS_CARD_SURFACE = cn(
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
  'shadow-[0_1px_2px_rgba(16,24,40,0.05)]',
  'dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
);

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
  'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ring-1 ring-inset ring-[color:var(--line2)]',
  'bg-[color:var(--s4)] text-[color:var(--t2)]',
  'dark:bg-white/[0.06]',
);

/** Secondary outline button on analytics headers. */
export const REP_ANALYTICS_OUTLINE_BTN_CLASS = cn(
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[12px] font-semibold text-[color:var(--t1)]',
  'transition-colors hover:border-[color:rgba(16,24,40,0.16)] hover:bg-[color:var(--s2)]',
  'dark:bg-[color:var(--s2)] dark:hover:border-[color:rgba(255,255,255,0.14)] dark:hover:bg-[color:var(--s3)]',
);

/** Shared spacing + surface tokens for rep analytics panels. */
export const repAnalyticsUi = {
  sectionLabel:
    'text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]',
  sectionGap: 'space-y-6',
  kpiGrid: 'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4',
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
    'outline-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30',
  selectedTile: 'bg-[color:var(--blue)]/[0.11]',
  idleTile: cn(
    'bg-[color:var(--s2)]/90 hover:bg-[color:var(--s2)]',
    'dark:bg-[color:var(--s3)]/55 dark:hover:bg-[color:var(--s3)]/75',
  ),
} as const;

export function repSectionTitle(className?: string) {
  return cn(repAnalyticsUi.sectionLabel, className);
}
