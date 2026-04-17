import { cn } from '@/lib/utils';

/** Hatch admin sidebar — ties to `--hatch-admin-sidebar` in globals.css */
export const HATCH_ADMIN_SIDEBAR_BG = 'hsl(var(--hatch-admin-sidebar))';

/** Lead Library / Sessions-style surface: elevated card on the app canvas. */
export const HATCH_ELEVATED_CARD_CLASS =
  'rounded-2xl border border-border bg-card text-foreground shadow-sm';

/**
 * Page-level ambient — same family as CRM integrations (`sn-aurora-hero` in globals.css):
 * soft violet + brand red radial wash behind content.
 */
export const HATCH_PAGE_AMBIENT_LAYER_CLASS =
  'pointer-events-none absolute inset-x-0 top-0 h-[min(420px,48vh)] sn-aurora-hero opacity-[0.26] dark:opacity-[0.36]';

/**
 * Lead Library–style vertical wash (primary → fuchsia) layered under Hatch chrome content.
 * Pairs with {@link HATCH_PAGE_AMBIENT_LAYER_CLASS} for extra depth in light and dark mode.
 */
export const HATCH_LEAD_STYLE_HERO_GRADIENT_CLASS =
  'pointer-events-none absolute inset-x-0 top-0 z-[1] h-[min(380px,52vh)] bg-gradient-to-b from-primary/16 via-fuchsia-500/10 to-transparent dark:from-primary/12 dark:via-fuchsia-500/14 dark:to-transparent';

/**
 * Compact Hatch tiles — solid card surface (standard `bg-card`, no gradient glass).
 * Add padding in the caller (`p-4`, `p-5`, etc.).
 */
export const HATCH_BENTO_TILE_CLASS =
  'rounded-2xl border border-border bg-card text-foreground shadow-sm';

/**
 * Large Hatch panels — same solid card treatment as the rest of the admin UI.
 */
export const HATCH_DEEP_PANEL_CLASS = cn(
  'relative overflow-hidden rounded-2xl border border-border/80 bg-card text-foreground shadow-sm',
  'dark:border-white/[0.08] dark:shadow-[0_22px_56px_-32px_rgba(0,0,0,0.75)]',
  'transition-[box-shadow,border-color] hover:shadow-md dark:hover:border-white/[0.1]',
);

/**
 * Course hub section shelf — slightly **deeper** than {@link HATCH_BENTO_TILE_CLASS} / `bg-card` tiles
 * (matches Hatch dashboard: dark canvas under lighter stat cards). Light: calm paper-like slab;
 * dark: deep slate for contrast with inner cards.
 */
export const HATCH_COURSE_HUB_SHELF_CLASS = cn(
  'relative overflow-hidden rounded-2xl border text-foreground',
  'border-border/70 bg-gradient-to-b from-card via-muted/30 to-muted/15 shadow-sm',
  'ring-1 ring-black/[0.025] dark:ring-white/[0.04]',
  'dark:border-white/[0.07]',
  'dark:bg-gradient-to-b dark:from-[hsl(224_36%_12%)] dark:via-[hsl(224_35%_11%)] dark:to-[hsl(226_38%_9.5%)]',
  'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.035)]',
);

/**
 * Training Hub “program” shell — same as {@link TrainingHubBrowse} industry section:
 * `sn-panel-dark` navy charcoal (not flat black), subtle border + depth.
 */
export const HATCH_TRAINING_PROGRAM_SHELL_CLASS = cn(
  'sn-panel-dark relative overflow-hidden rounded-2xl border border-border text-foreground',
  'shadow-[0_24px_80px_-32px_rgba(0,0,0,0.35)] dark:border-white/10 dark:shadow-[0_24px_80px_-32px_rgba(0,0,0,0.55)]',
);

/** Inner tiles on top of {@link HATCH_TRAINING_PROGRAM_SHELL_CLASS} — raised “briefing card” on the navy shell. */
export const HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS = cn(
  'rounded-2xl border text-foreground',
  'border-zinc-200/80 bg-gradient-to-b from-card to-zinc-50/70 shadow-sm',
  'dark:border-white/[0.09] dark:from-[hsl(224_28%_16%)] dark:to-[hsl(224_32%_12%)]',
  'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.055),0_10px_36px_-18px_rgba(0,0,0,0.55)]',
);

/**
 * Hatch owner setup flow pages (Company DNA, product messaging, training, create course):
 * shared content width and elevated shells — keep in sync with `company-dna/page.tsx`.
 */
export const HATCH_SETUP_FLOW_CONTENT_MAX = 'max-w-7xl';

export const HATCH_SETUP_FLOW_MAIN_SHELL_CLASS = cn(
  'relative z-0 w-full overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm',
  'dark:border-white/[0.08] dark:shadow-[0_24px_56px_-32px_rgba(0,0,0,0.55)]',
);

export const HATCH_SETUP_FLOW_FOOTER_BAR_CLASS = cn(
  'mx-auto flex w-full flex-col-reverse gap-3 rounded-2xl border border-border/60 bg-card/90 px-5 py-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between',
  'dark:border-white/[0.07] dark:bg-card/80',
  HATCH_SETUP_FLOW_CONTENT_MAX,
);

/** Short gradient rule under setup headlines — DNA-adjacent color without chapter progress bars. */
export const HATCH_SETUP_FLOW_HEADLINE_ACCENT_CLASS =
  'h-1 w-14 shrink-0 rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-[var(--sn-red)] opacity-90 shadow-sm';

/** Nested inset blocks inside Hatch panels — soft edge, no “chalky” rim in dark mode. */
export const HATCH_NESTED_INSET_TILE_CLASS = cn(
  'rounded-xl border border-border/70 bg-muted/40 text-foreground',
  'dark:border-white/[0.06] dark:bg-white/[0.035]',
  'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045)]',
);

/** AI coach / assistant strips — violet wash + subtle ring (reads as “smart layer”, not a form box). */
export const HATCH_AI_COACH_SURFACE_CLASS = cn(
  'rounded-xl border-0 bg-gradient-to-br from-violet-500/[0.08] via-muted/30 to-[var(--sn-red)]/[0.06]',
  'text-foreground/95 shadow-sm ring-1 ring-inset ring-white/10',
  'dark:from-violet-500/12 dark:via-white/[0.03] dark:to-[var(--sn-red)]/10 dark:ring-white/[0.07]',
);

/**
 * Primary CTA on Training Hub coach (“Jump to scenarios”) — violet → fuchsia pill.
 * Reuse for Hatch flows that should match that surface (e.g. company research brief actions).
 */
export const TRAINING_HUB_SCENARIO_CTA_CLASSNAME =
  'inline-flex items-center justify-center gap-2 rounded-full border-0 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-900/40 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-background';

/** Hatch dashboard metric tiles — solid card, standard border. */
export const HATCH_STAT_CARD_CLASSNAME = cn(
  'rounded-xl border border-border bg-card p-5 text-foreground shadow-sm',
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
