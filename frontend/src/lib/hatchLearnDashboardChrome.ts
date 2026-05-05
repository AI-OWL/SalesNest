/**
 * Shared Hatch Learn learner UI — matches overview + leaderboard shells.
 */

/** Matches Manager home / Workspace rhythm: same horizontal padding and top offset as `ManagerHomeContent`. */
export const HATCH_LEARN_DASHBOARD_INNER =
  'relative mx-auto flex w-full max-w-[min(100%,92rem)] flex-1 flex-col px-4 pb-10 pt-8 sm:px-5 sm:pt-10 md:px-6 lg:px-8';

/** Matches dashboard card chrome: elevated surface, light border, no heavy drop shadow */
export const LB_CARD_OUTER =
  'relative overflow-hidden rounded-2xl border border-border/80 bg-card/90 shadow-none backdrop-blur-sm dark:border-white/10';

export const LB_METRIC_CELL =
  'rounded-xl border border-border/60 bg-muted/30 px-4 py-3 transition-colors hover:bg-muted/45 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/[0.07]';

export const LB_TABLE_SHELL =
  'overflow-hidden rounded-2xl border border-border/80 bg-card/90 shadow-none backdrop-blur-sm dark:border-white/10';

/** Primary CTA shadow — aligned with Sales Rep dashboard primary buttons */
export const LB_PRIMARY_CTA_SHADOW = 'shadow-[0_2px_10px_hsl(var(--primary)/0.25)]';

/** Page section title (matches sales rep section weight) */
export const LEARN_PAGE_TITLE = 'text-2xl font-semibold tracking-tight text-foreground';

/** Inset panel inside cards (tips, “why” blocks) */
export const LB_INSET_PANEL =
  'rounded-xl border border-border/60 bg-muted/25 px-4 py-3 dark:border-white/[0.08] dark:bg-white/[0.04]';

/** PipelineView STATUS + distinct “tabs” for recent-activity rows (learn overview). */
export const HATCH_RECENT_ROW: Record<
  'completed' | 'in_progress' | 'not_started',
  { row: string; bar: string; dot: string }
> = {
  completed: {
    row: 'border-l-[3px] border-l-emerald-500 bg-emerald-500/[0.06] hover:bg-emerald-500/10 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/[0.14]',
    bar: 'from-emerald-500 to-teal-500',
    dot: 'bg-emerald-500',
  },
  in_progress: {
    row: 'border-l-[3px] border-l-amber-400 bg-amber-400/[0.09] hover:bg-amber-400/16 dark:border-l-yellow-400 dark:bg-yellow-400/[0.10] dark:hover:bg-yellow-400/[0.16]',
    bar: 'from-yellow-300 via-amber-300 to-amber-600 dark:from-yellow-400 dark:via-amber-400 dark:to-amber-600',
    dot: 'bg-amber-400 dark:bg-yellow-400',
  },
  not_started: {
    row: 'border-l-[3px] border-l-red-500 bg-red-500/[0.06] hover:bg-red-500/11 dark:border-l-red-500 dark:bg-red-500/[0.10] dark:hover:bg-red-500/[0.16]',
    bar: 'from-red-400 to-red-600 dark:from-red-500 dark:to-red-700',
    dot: 'bg-red-500',
  },
};
