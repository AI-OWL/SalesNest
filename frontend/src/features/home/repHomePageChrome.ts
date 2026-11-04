import { cn } from '@/lib/utils';

/** Matches admin workspace column rhythm. */
export const REP_HOME_PAGE_COLUMN = 'sn-dashboard-readable w-full space-y-8';

/** @deprecated Use `RepPageHeader` — kept for gradual migration. */
export const REP_HOME_PAGE_HEADER = cn(
  'flex w-full min-w-0 shrink-0 items-start justify-between gap-4 bg-[color:var(--bg)] pb-8 pt-7',
);

/** Muted copy grey — matches admin secondary text. */
export const REP_HOME_MUTED_TEXT = 'text-[color:var(--t2)]';

/* ─── Rep home overview typography (~1280px targets) ─── */

export const REP_OVERVIEW_PAGE_TITLE =
  'text-[30px] font-bold leading-[1.15] tracking-[-0.02em] text-[color:var(--t1)]';

export const REP_OVERVIEW_PAGE_SUBTITLE =
  'sn-measure text-[16px] font-normal leading-normal text-[color:var(--text-dim)]';

export const REP_OVERVIEW_CARD_TITLE =
  'text-[20px] font-bold leading-snug text-[color:var(--t1)]';

export const REP_OVERVIEW_BANNER_EYEBROW =
  'text-[12px] font-bold uppercase tracking-[0.07em] text-[color:var(--blue)]';

export const REP_OVERVIEW_BANNER_TITLE =
  'text-[22px] font-bold leading-snug text-[color:var(--t1)]';

export const REP_OVERVIEW_BANNER_BODY =
  'text-[15px] font-normal leading-normal text-[color:var(--t2)]';

export const REP_OVERVIEW_KPI_LABEL =
  'text-[14px] font-semibold leading-snug text-[color:var(--t1)]';

/** KPI label alias — same scale as {@link REP_OVERVIEW_KPI_LABEL}. */
export const REP_OVERVIEW_KPI_EYEBROW = REP_OVERVIEW_KPI_LABEL;

export const REP_OVERVIEW_SCORE_VALUE =
  'text-[30px] font-bold tabular-nums tracking-[-0.02em] text-[color:var(--t1)]';

export const REP_OVERVIEW_SCORE_DENOM =
  'text-[20px] font-normal tabular-nums text-[color:var(--t3)]';

/** Counts and focus skill name — e.g. 3 of 5, skill label, None yet (muted). */
export const REP_OVERVIEW_KPI_STAT =
  'text-[22px] font-bold leading-snug tabular-nums text-[color:var(--t1)]';

export const REP_OVERVIEW_METRIC_MUTED = 'text-[color:var(--t3)]';

export const REP_OVERVIEW_GOAL_SUBMETRIC =
  'text-[22px] font-bold tabular-nums text-[color:var(--t1)]';

/** @deprecated Use {@link REP_OVERVIEW_KPI_STAT} or {@link REP_OVERVIEW_SCORE_VALUE}. */
export const REP_OVERVIEW_METRIC_XL = REP_OVERVIEW_SCORE_VALUE;

/** @deprecated Use {@link REP_OVERVIEW_KPI_STAT}. */
export const REP_OVERVIEW_METRIC_LG = REP_OVERVIEW_KPI_STAT;

/** @deprecated Use {@link REP_OVERVIEW_GOAL_SUBMETRIC}. */
export const REP_OVERVIEW_METRIC_MD = REP_OVERVIEW_GOAL_SUBMETRIC;

export const REP_OVERVIEW_KPI_CAPTION =
  'text-[13px] font-normal leading-snug text-[color:var(--t2)]';

export const REP_OVERVIEW_CAPTION =
  'text-[13px] font-normal leading-snug text-[color:var(--t3)]';

export const REP_OVERVIEW_HELPER = REP_OVERVIEW_KPI_CAPTION;

export const REP_OVERVIEW_KPI_PILL =
  'text-[13px] font-semibold tabular-nums leading-none';

export const REP_OVERVIEW_BODY = REP_OVERVIEW_BANNER_BODY;

export const REP_OVERVIEW_BODY_PRIMARY =
  'text-[14px] font-normal leading-[1.5] text-[color:var(--t1)]';

export const REP_OVERVIEW_COACHING_BLOCK_TITLE =
  'flex items-center gap-1.5 text-[15px] font-bold leading-snug text-[color:var(--g)]';

export const REP_OVERVIEW_COACHING_BLOCK_TITLE_AMBER =
  'flex items-center gap-1.5 text-[15px] font-bold leading-snug text-[color:var(--a)]';

/** @deprecated Use {@link REP_OVERVIEW_COACHING_BLOCK_TITLE}. */
export const REP_OVERVIEW_COACHING_LABEL_GREEN = REP_OVERVIEW_COACHING_BLOCK_TITLE;

/** @deprecated Use {@link REP_OVERVIEW_COACHING_BLOCK_TITLE_AMBER}. */
export const REP_OVERVIEW_COACHING_LABEL_AMBER = REP_OVERVIEW_COACHING_BLOCK_TITLE_AMBER;

export const REP_OVERVIEW_LINK =
  'text-[14px] font-medium text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]';

export const REP_OVERVIEW_LINK_SM = REP_OVERVIEW_LINK;

export const REP_OVERVIEW_ASSIGNMENT_TITLE =
  'text-[15px] font-medium leading-snug text-[color:var(--t1)]';

export const REP_OVERVIEW_ASSIGNMENT_DUE =
  'text-[12px] font-medium leading-none text-[color:var(--t3)]';

export const REP_OVERVIEW_FIELD_EYEBROW =
  'text-[11px] font-bold uppercase tracking-[0.08em] text-[color:var(--t3)]';

export const REP_OVERVIEW_GOAL_REVENUE =
  'text-[40px] font-bold tabular-nums tracking-[-0.02em] text-[color:var(--t1)]';

export const REP_OVERVIEW_GOAL_TARGET_SUFFIX =
  'text-[15px] font-normal tabular-nums text-[color:var(--t2)]';

/** @deprecated Use {@link REP_OVERVIEW_GOAL_TARGET_SUFFIX}. */
export const REP_OVERVIEW_METRIC_SUB = REP_OVERVIEW_GOAL_TARGET_SUFFIX;

export const REP_OVERVIEW_GOAL_PCT =
  'text-[14px] font-medium tabular-nums text-[color:var(--blue)]';

export const REP_OVERVIEW_GOAL_SUBMETRIC_LABEL =
  'text-[14px] font-normal leading-snug text-[color:var(--t2)]';

export const REP_OVERVIEW_GOAL_EDIT_LINK =
  'inline-flex items-center gap-0.5 align-middle text-[14px] font-medium text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)]';

/** Admin-aligned blue eyebrow (see `WorkspacePageHeader`). */
export const REP_HOME_HEADER_EYEBROW =
  'mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]';

export const REP_HOME_HEADER_TITLE =
  'mb-2 text-sn-xl font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]';

export const REP_HOME_HEADER_SUBTITLE =
  'text-sn-sm font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]';

export const REP_HOME_NAV_LINK = cn(
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3',
  'text-sn-xs font-semibold text-[color:var(--t1)] transition-colors',
  'hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)]',
);

export const REP_HOME_NAV_LINK_GHOST = cn(
  'inline-flex h-8 items-center rounded-lg px-3 text-sn-xs font-semibold text-[color:var(--t2)]',
  'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--blue)]',
);

/** Primary CTA on program cards and course detail — matches analytics / learn landing. */
export const REP_HOME_PRIMARY_BTN = cn(
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-4',
  'bg-[color:var(--blue)] text-sn-xs font-semibold text-white',
  'shadow-[0_1px_0_rgba(255,255,255,0.14)_inset]',
  'transition-colors hover:bg-[color:var(--blue-h)]',
);

/** Compact primary card action on programs grid (Start / Continue / Review). */
export const REP_HOME_CARD_BTN = cn(
  REP_HOME_PRIMARY_BTN,
  'h-7 w-full gap-1 rounded-md px-2.5 text-sn-xs',
);

/** Secondary card action — outline, pairs with primary learn CTA. */
export const REP_HOME_CARD_BTN_SECONDARY = cn(
  'inline-flex h-7 w-full items-center justify-center gap-1 rounded-md border border-[color:var(--line2)]',
  'bg-[color:var(--s2)] px-2.5 text-sn-xs font-semibold text-[color:var(--t2)]',
  'transition-colors hover:border-[color:rgba(255,255,255,0.14)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  'disabled:pointer-events-none disabled:opacity-45',
);

export const REP_HOME_SECTION_EYEBROW =
  'mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]';

export const REP_HOME_SECTION_TITLE =
  'text-sn-md font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]';

export const REP_HOME_SECTION_DESC =
  'mt-1.5 max-w-xl text-sn-sm leading-snug text-[color:var(--t2)]';

/** Compact XP / streak chips in the home header. */
export const REP_HOME_STAT_CHIP = cn(
  'inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/90 px-2.5 py-1.5',
  'shadow-[0_1px_8px_rgba(0,0,0,0.12)]',
);

export const REP_HOME_SELECT_TRIGGER = cn(
  'h-10 min-h-10 w-full min-w-0 justify-between gap-2 rounded-[10px]',
  'border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-0',
  'text-left text-sn-sm font-semibold leading-snug text-[color:var(--t1)]',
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
  'text-sn-sm leading-snug text-[color:var(--t1)]',
  'transition-colors outline-none',
  'focus:bg-[color:var(--blue)]/12 focus:text-[color:var(--t1)]',
  'data-[highlighted]:bg-[color:var(--s3)] data-[highlighted]:text-[color:var(--t1)]',
  'data-[state=checked]:bg-[color:var(--blue)]/14 data-[state=checked]:font-semibold data-[state=checked]:text-[color:var(--blue)]',
  '[&_svg]:text-[color:var(--blue)]',
);
