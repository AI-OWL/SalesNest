import { cn } from '@/lib/utils';

/** Hatch admin sidebar — ties to `--hatch-admin-sidebar` in globals.css */
export const HATCH_ADMIN_SIDEBAR_BG = 'hsl(var(--hatch-admin-sidebar))';

/** Lead Library / Sessions-style surface: elevated card on the app canvas. */
export const HATCH_ELEVATED_CARD_CLASS =
  'rounded-2xl border border-border/80 bg-card/90 text-foreground shadow-elevated backdrop-blur-sm';

/**
 * Page-level ambient — same family as CRM integrations (`sn-aurora-hero` in globals.css):
 * soft violet + brand red radial wash behind content.
 */
export const HATCH_PAGE_AMBIENT_LAYER_CLASS =
  'pointer-events-none absolute inset-x-0 top-0 h-[min(420px,48vh)] sn-aurora-hero opacity-[0.26] dark:opacity-[0.36]';

/**
 * Compact “bento” tiles — CRM integration stats + Lead Library nested depth (`sn-panel-dark`).
 * Add padding in the caller (`p-4`, `p-5`, etc.).
 */
export const HATCH_BENTO_TILE_CLASS =
  'sn-panel-dark rounded-2xl border border-border/80 dark:border-white/10 shadow-lg backdrop-blur-sm';

/**
 * Large panels — integration CRMCard-style lift, primary hairline at top, hover red lift in dark mode.
 */
export const HATCH_DEEP_PANEL_CLASS = cn(
  'relative overflow-hidden rounded-2xl border border-border/80 dark:border-white/10',
  'sn-panel-dark shadow-[0_18px_50px_-28px_rgba(0,0,0,0.52)] backdrop-blur-sm',
  'transition-[box-shadow,border-color] dark:shadow-[0_18px_50px_-26px_rgba(0,0,0,0.62)]',
  'hover:border-primary/25 dark:hover:shadow-[0_22px_58px_-24px_rgba(229,57,53,0.22)]',
  'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-[1] before:h-px before:bg-gradient-to-r before:from-transparent before:via-primary/45 before:to-transparent',
);

/** Lead Library “Practice intelligence” inner metric cells. */
export const HATCH_NESTED_INSET_TILE_CLASS =
  'rounded-xl border border-border/60 bg-background/40 dark:bg-background/25';

/**
 * Primary CTA on Training Hub coach (“Jump to scenarios”) — violet → fuchsia pill.
 * Reuse for Hatch flows that should match that surface (e.g. company research brief actions).
 */
export const TRAINING_HUB_SCENARIO_CTA_CLASSNAME =
  'inline-flex items-center justify-center gap-2 rounded-full border-0 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/**
 * Hatch dashboard metric tiles — Training Hub–style bento: `sn-panel-dark`, subtle border,
 * large value + muted label (no red drop shadow).
 */
export const HATCH_STAT_CARD_CLASSNAME = cn(
  'sn-panel-dark rounded-xl border border-border/70 p-5 dark:border-white/10 shadow-md backdrop-blur-sm',
);

/**
 * Large panel ambient — matches Training Hub: soft **red** (brand) + **violet** (secondary).
 */
export const HATCH_HUB_AMBIENT_STYLE = {
  background:
    'radial-gradient(ellipse 62% 70% at 0% 0%, rgba(229,57,53,0.14), transparent 54%), radial-gradient(ellipse 52% 60% at 100% 100%, rgba(167,139,250,0.18), transparent 52%)',
} as const;

/**
 * Main Hatch admin content column — uses `--app-canvas` tokens (globals.css).
 * tailwind-merge drops conflicting `bg-background` from SnHatchPageCanvas when this is passed.
 */
export const HATCH_ADMIN_CANVAS_CLASS =
  'bg-background font-sans text-foreground';

/**
 * Card surfaces — align with Sessions / `app-surface-card` (see globals.css).
 * Slight lift in light mode; restrained shadow in dark mode.
 */
export function hatchElevatedCard(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-elevated', className);
}

export function hatchCalmCard(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}

export function hatchSolidPanel(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}

/** Large setup / wizard panels — restrained shadow (pairs with `.hatch-setup-shell` in globals.css). */
export function hatchSectionSurface(className?: string) {
  return cn('rounded-2xl border border-border bg-card text-foreground shadow-sm', className);
}
