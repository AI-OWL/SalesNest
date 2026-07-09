import { cn } from '@/lib/utils';

/** Borderless scenario tiles — depth from surface + shadow, not rims. */
export const TRAINING_SCENARIO_CARD_CLASS = cn(
  'rounded-2xl bg-[color:var(--s2)] text-[color:var(--t1)]',
  'shadow-[0_1px_0_rgba(255,255,255,0.04)_inset]',
  'transition-[background-color,box-shadow,transform] duration-200',
);

export const TRAINING_SCENARIO_CARD_HOVER_CLASS = cn(
  'hover:bg-[color:color-mix(in_oklab,var(--blue)_5%,var(--s2))]',
  'hover:shadow-[0_12px_32px_-20px_rgba(0,0,0,0.55)]',
  'active:translate-y-px',
);

export const TRAINING_FOCUS_PILL_ACTIVE =
  'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] text-[color:var(--blue)]';

export const TRAINING_FOCUS_PILL_IDLE =
  'bg-[color:var(--s3)]/60 text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]';

export const TRAINING_SOFT_PANEL_CLASS = 'rounded-2xl bg-[color:var(--s2)]/70 p-6 sm:p-7';

/** @deprecated Use {@link TRAINING_SOFT_PANEL_CLASS} — kept for older Training Hub bundles. */
export const HUB_SECTION_CLASS = TRAINING_SOFT_PANEL_CLASS;

/** DISC persona chips on Training Hub scenario tiles — readable in light + dark. */
export const TRAINING_DISC_CHIP_CLASS = {
  D: cn('bg-orange-500/12', 'text-orange-700 dark:text-orange-300'),
  I: cn('bg-amber-500/12', 'text-amber-800 dark:text-amber-300'),
  S: cn('bg-emerald-500/12', 'text-emerald-700 dark:text-emerald-400'),
  C: cn('bg-sky-500/12', 'text-sky-700 dark:text-sky-400'),
} as const;

export const TRAINING_DISC_RING_CLASS = {
  D: 'ring-orange-500/30',
  I: 'ring-amber-500/30',
  S: 'ring-emerald-500/30',
  C: 'ring-sky-500/30',
} as const;
