import type { WorkBoardStatus } from './api'

/** The board shows 4 columns. Legacy 'check' items display under 'in_progress'. */
export type DisplayStatus = 'todo' | 'in_progress' | 'blocked' | 'done'

export function normalizeStatus(status: WorkBoardStatus): DisplayStatus {
  return status === 'check' ? 'in_progress' : status
}

/** Single source of truth for status label/dot/pill — column headers, list pills, and people-view rows all read from here. Neutral, no per-status color. */
export const STATUS_META: Record<DisplayStatus, { label: string; dot: string; pill: string }> = {
  todo: {
    label: 'To do',
    dot: 'bg-neutral-400 dark:bg-neutral-500',
    pill: 'bg-muted text-muted-foreground',
  },
  in_progress: {
    label: 'In progress',
    dot: 'bg-neutral-400 dark:bg-neutral-500',
    pill: 'bg-muted text-muted-foreground',
  },
  blocked: {
    label: 'Blocked',
    dot: 'bg-neutral-400 dark:bg-neutral-500',
    pill: 'bg-muted text-muted-foreground',
  },
  done: {
    label: 'Done',
    dot: 'bg-neutral-900 dark:bg-neutral-100',
    pill: 'bg-foreground/10 text-foreground',
  },
}

export const STATUS_ORDER: DisplayStatus[] = ['todo', 'in_progress', 'blocked', 'done']
