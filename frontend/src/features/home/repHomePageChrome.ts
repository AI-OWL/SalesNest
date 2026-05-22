import { cn } from '@/lib/utils';

/** Matches `/hatch/learn/analytics` readable column rhythm. */
export const REP_HOME_PAGE_COLUMN = 'sn-dashboard-readable w-full space-y-8';

export const REP_HOME_PAGE_HEADER = cn(
  'flex flex-col gap-5 border-b border-[color:var(--line2)] pb-7',
  'sm:flex-row sm:items-start sm:justify-between',
);

/** Muted copy grey — matches “My learning” eyebrow (`--t2`). Prefer over `--t3` on rep surfaces. */
export const REP_HOME_MUTED_TEXT = 'text-[color:var(--t2)]';

export const REP_HOME_HEADER_EYEBROW =
  'text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]';

export const REP_HOME_HEADER_TITLE =
  'text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]';

export const REP_HOME_HEADER_SUBTITLE =
  'max-w-xl text-[13px] leading-snug text-[color:var(--t2)]';

export const REP_HOME_NAV_LINK = cn(
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3',
  'text-[12px] font-semibold text-[color:var(--t1)] transition-colors',
  'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
);

export const REP_HOME_NAV_LINK_GHOST = cn(
  'inline-flex h-8 items-center rounded-lg px-3 text-[12px] font-semibold text-[color:var(--t2)]',
  'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]',
);

/** Primary CTA on program cards and course detail — matches analytics / learn landing. */
export const REP_HOME_PRIMARY_BTN = cn(
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-4',
  'bg-[color:var(--blue)] text-[12px] font-semibold text-white',
  'shadow-[0_1px_0_rgba(255,255,255,0.14)_inset]',
  'transition-colors hover:bg-[color:var(--blue-h)]',
);

/** Compact primary card action on programs grid (Start / Continue / Review). */
export const REP_HOME_CARD_BTN = cn(
  REP_HOME_PRIMARY_BTN,
  'h-7 w-full gap-1 rounded-md px-2.5 text-[11px]',
);

/** Secondary card action — outline, pairs with primary learn CTA. */
export const REP_HOME_CARD_BTN_SECONDARY = cn(
  'inline-flex h-7 w-full items-center justify-center gap-1 rounded-md border border-[color:var(--line2)]',
  'bg-[color:var(--s2)] px-2.5 text-[11px] font-semibold text-[color:var(--t2)]',
  'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  'disabled:pointer-events-none disabled:opacity-45',
);

export const REP_HOME_SECTION_EYEBROW = REP_HOME_HEADER_EYEBROW;

export const REP_HOME_SECTION_TITLE =
  'text-[16px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]';

export const REP_HOME_SECTION_DESC =
  'mt-1.5 max-w-xl text-[13px] leading-snug text-[color:var(--t2)]';

/** Compact XP / streak chips in the home header. */
export const REP_HOME_STAT_CHIP = cn(
  'inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/90 px-2.5 py-1.5',
  'shadow-[0_1px_8px_rgba(0,0,0,0.12)]',
);

export const REP_HOME_SELECT_TRIGGER = cn(
  'h-10 min-h-10 w-full min-w-0 justify-between gap-2 rounded-[10px]',
  'border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-0',
  'text-left text-[13px] font-semibold leading-snug text-[color:var(--t1)]',
  'shadow-[0_1px_10px_rgba(0,0,0,0.16)]',
  'transition-[border-color,background-color,box-shadow] duration-200',
  'hover:border-[color:rgba(255,255,255,0.14)]',
  'hover:bg-[color:color-mix(in_oklab,var(--s3)_90%,var(--s2)_10%)]',
  'focus-visible:border-[color:var(--blue)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/22',
  'data-[state=open]:border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line2))]',
  'data-[state=open]:ring-2 data-[state=open]:ring-[color:var(--blue)]/16',
  '[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-[color:var(--t2)] [&_svg]:opacity-75',
  '*:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:whitespace-normal',
);

export const REP_HOME_SELECT_CONTENT = cn(
  'z-[80] min-w-[var(--radix-select-trigger-width)] max-w-[min(100vw-2rem,24rem)]',
  'rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5',
  'shadow-[0_10px_32px_rgba(0,0,0,0.38)]',
);

export const REP_HOME_SELECT_ITEM = cn(
  'cursor-pointer rounded-[8px] py-2.5 pl-2.5 pr-8',
  'text-[13px] leading-snug text-[color:var(--t1)]',
  'transition-colors outline-none',
  'focus:bg-[color:var(--blue)]/12 focus:text-[color:var(--t1)]',
  'data-[highlighted]:bg-[color:var(--s3)] data-[highlighted]:text-[color:var(--t1)]',
  'data-[state=checked]:bg-[color:var(--blue)]/14 data-[state=checked]:font-semibold data-[state=checked]:text-[color:var(--blue)]',
  '[&_svg]:text-[color:var(--blue)]',
);
