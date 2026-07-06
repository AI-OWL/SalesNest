import { cn } from '@/lib/utils';

/** Shared spacing + surface tokens for rep analytics panels. */
export const repAnalyticsUi = {
  sectionLabel:
    'text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]',
  sectionGap: 'space-y-6',
  kpiGrid: 'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4',
  kpiTile: cn(
    'isolate flex min-h-[132px] min-w-0 flex-col overflow-hidden',
    'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]',
    'shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
    'transition-[transform,border-color,box-shadow] duration-200',
    'motion-safe:hover:-translate-y-px',
    'hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
  ),
  panel: 'overflow-hidden rounded-2xl bg-[color:var(--s2)]/16',
  panelSection: 'px-5 py-5 sm:px-6 sm:py-6',
  subPanel: 'rounded-xl bg-[color:var(--s3)]/50 px-4 py-4',
  divider: 'h-px bg-white/[0.06]',
  dividerVertical: 'hidden w-px self-stretch bg-white/[0.06] lg:block',
  interactive:
    'outline-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30',
  selectedTile: 'bg-[color:var(--blue)]/[0.11]',
  idleTile: 'bg-[color:var(--s3)]/55 hover:bg-[color:var(--s3)]/75',
} as const;

export function repSectionTitle(className?: string) {
  return cn(repAnalyticsUi.sectionLabel, className);
}
