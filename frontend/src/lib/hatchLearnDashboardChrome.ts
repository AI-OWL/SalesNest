/**
 * Shared Hatch Learn learner UI — matches overview + leaderboard shells.
 */

export const HATCH_LEARN_DASHBOARD_INNER =
  'relative mx-auto flex w-full max-w-[min(100%,92rem)] flex-1 flex-col px-6 pb-10 pt-6 lg:px-8 lg:pt-8';

export const LB_CARD_OUTER =
  'relative overflow-hidden rounded-2xl border border-border shadow-xl dark:border-white/10';

export const LB_METRIC_CELL =
  'rounded-xl border border-border bg-white/70 px-4 py-3 backdrop-blur-sm transition-colors hover:bg-white/90 dark:border-white/10 dark:bg-black/25 dark:hover:border-white/15';

export const LB_TABLE_SHELL =
  'overflow-hidden rounded-2xl border border-border bg-card shadow-xl dark:border-white/10';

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
