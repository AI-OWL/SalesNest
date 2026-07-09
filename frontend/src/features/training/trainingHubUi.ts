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
