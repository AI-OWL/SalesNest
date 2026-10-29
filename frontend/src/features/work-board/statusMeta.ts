import type { WorkBoardStatus } from './api'

/** Single source of truth for status color/label — column headers, column backgrounds, list pills, and people-view rows all read from here. */
export const STATUS_META: Record<
  WorkBoardStatus,
  { label: string; dot: string; pill: string; columnBg: string; columnHeaderBg: string }
> = {
  todo: {
    label: 'To do',
    dot: 'bg-muted-foreground',
    pill: 'bg-muted text-muted-foreground',
    columnBg: 'bg-slate-500/[0.06] dark:bg-slate-400/[0.07]',
    columnHeaderBg: 'bg-slate-500/10 dark:bg-slate-400/10',
  },
  in_progress: {
    label: 'In progress',
    dot: 'bg-amber-500',
    pill: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    columnBg: 'bg-amber-500/[0.06] dark:bg-amber-400/[0.07]',
    columnHeaderBg: 'bg-amber-500/10 dark:bg-amber-400/10',
  },
  check: {
    label: 'Check',
    dot: 'bg-violet-500',
    pill: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
    columnBg: 'bg-violet-500/[0.06] dark:bg-violet-400/[0.07]',
    columnHeaderBg: 'bg-violet-500/10 dark:bg-violet-400/10',
  },
  blocked: {
    label: 'Blocked',
    dot: 'bg-red-500',
    pill: 'bg-red-500/10 text-red-600 dark:text-red-400',
    columnBg: 'bg-red-500/[0.06] dark:bg-red-400/[0.07]',
    columnHeaderBg: 'bg-red-500/10 dark:bg-red-400/10',
  },
  done: {
    label: 'Done',
    dot: 'bg-success',
    pill: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    columnBg: 'bg-emerald-500/[0.06] dark:bg-emerald-400/[0.07]',
    columnHeaderBg: 'bg-emerald-500/10 dark:bg-emerald-400/10',
  },
}

export const STATUS_ORDER: WorkBoardStatus[] = ['todo', 'in_progress', 'check', 'blocked', 'done']
