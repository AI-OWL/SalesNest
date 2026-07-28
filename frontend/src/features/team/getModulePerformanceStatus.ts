/**
 * Module-level performance status for the workspace Module performance table.
 * Distinct from per-rep {@link getRepStatus} — aggregates assignment / attempt / score signals.
 */

import { TEAM_COACHING_SCORE_THRESHOLD } from '@/features/team/getRepStatus'
import { TEAM_CERTIFICATION_SCORE_THRESHOLD } from '@/features/team/teamTrainingProgress'

/**
 * Reachable statuses today. "Overdue" is intentionally omitted until HatchModule
 * exposes a real due-date field — do not re-add a never-triggering branch.
 */
export type ModulePerformanceStatus =
  | 'not_started'
  | 'in_progress'
  | 'on_track'
  | 'needs_coaching'
  | 'completed'

export const MODULE_PERFORMANCE_STATUS_LABELS: Record<ModulePerformanceStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  on_track: 'On track',
  needs_coaching: 'Needs coaching',
  completed: 'Completed',
}

export type ModulePerformanceStatusInput = {
  /** Reps assigned to this module (enrollment × module). */
  assignedCount: number
  /** Reps with a completed module attempt (finished the module). */
  completedCount: number
  /** Subset of completed that meet the pass bar (score ≥ cert threshold). */
  passedCount: number
  /** Reps actively in progress (attempted, not finished). */
  inProgressCount: number
  /** Average score among completed attempts with a measured score — null if none. */
  avgScore: number | null
}

/**
 * Pass bar for module-level “passed” among completed attempts.
 * Uses Hatch module certification default (65), not the coaching floor (60).
 */
export const MODULE_PASS_SCORE_THRESHOLD = TEAM_CERTIFICATION_SCORE_THRESHOLD

/**
 * Shared pass-rate formula for table + drill-down modal.
 * passed ÷ completed valid attempts; null when denominator is 0 (no completed attempts).
 * Unattempted assignments must never enter the denominator.
 */
export function modulePassRatePct(passedCount: number, completedCount: number): number | null {
  if (completedCount <= 0) return null
  return Math.round((Math.max(0, passedCount) / completedCount) * 100)
}

/**
 * Decide a single module-row status.
 * P0: zero completed AND zero in-progress → Not started
 * (never “Behind” / “0%” from empty attempts).
 *
 * Overdue: not in the status set — HatchModule has no due_date today.
 * When due dates ship, add `'overdue'` back and gate it on a real dueDate input.
 */
export function getModulePerformanceStatus(input: ModulePerformanceStatusInput): ModulePerformanceStatus {
  const assigned = Math.max(0, input.assignedCount)
  const completed = Math.max(0, input.completedCount)
  const inProgress = Math.max(0, input.inProgressCount)
  const avg = input.avgScore

  if (completed === 0 && inProgress === 0) {
    return 'not_started'
  }

  if (assigned > 0 && completed >= assigned) {
    return 'completed'
  }

  if (completed > 0 && avg != null && avg < TEAM_COACHING_SCORE_THRESHOLD) {
    return 'needs_coaching'
  }

  if (completed > 0) {
    const passRate = input.passedCount / completed
    if (passRate >= 0.72 || (avg != null && avg >= MODULE_PASS_SCORE_THRESHOLD)) {
      return 'on_track'
    }
  }

  if (inProgress > 0 || completed > 0) {
    return 'in_progress'
  }

  return 'not_started'
}

/** Table sort modes for Module performance. */
export type ModulePerformanceSort = 'training_order' | 'needs_attention'

export const MODULE_PERFORMANCE_SORT_OPTIONS: { value: ModulePerformanceSort; label: string }[] = [
  { value: 'training_order', label: 'Training order' },
  { value: 'needs_attention', label: 'Needs attention' },
]

/**
 * Needs-attention status priority (lower = surfaces first).
 * Coaching gaps first; finished / healthy modules last.
 */
const NEEDS_ATTENTION_STATUS_RANK: Record<ModulePerformanceStatus, number> = {
  needs_coaching: 0,
  in_progress: 1,
  not_started: 2,
  on_track: 3,
  completed: 4,
}

export type ModulePerformanceSortable = {
  /** Display sequence string, e.g. "01" — used for training-order sort. */
  number: string
  status: ModulePerformanceStatus
  /** Null when no completed attempts — sorts after measured rates. */
  passRate: number | null
  /** Null when no scored completions — sorts after measured scores. */
  avgScore: number | null
}

function trainingOrderIndex(number: string): number {
  const n = Number.parseInt(number, 10)
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER
}

/**
 * Sort module rows for the performance table.
 *
 * Training order: ascending module sequence (`number`).
 *
 * Needs attention (documented contract):
 * 1. Status rank: Needs coaching → In progress → Not started → On track → Completed
 * 2. Within the same status: lowest pass rate first; null pass rates last
 *    (no valid attempts are not treated as a failing rate)
 * 3. Tie-break: lowest avg score first; null scores last
 * 4. Tie-break: training order ascending
 */
export function sortModulePerformanceRows<T extends ModulePerformanceSortable>(
  rows: readonly T[],
  sort: ModulePerformanceSort,
): T[] {
  const next = [...rows]
  if (sort === 'training_order') {
    next.sort((a, b) => {
      const diff = trainingOrderIndex(a.number) - trainingOrderIndex(b.number)
      if (diff !== 0) return diff
      return a.number.localeCompare(b.number)
    })
    return next
  }

  next.sort((a, b) => {
    const rankDiff = NEEDS_ATTENTION_STATUS_RANK[a.status] - NEEDS_ATTENTION_STATUS_RANK[b.status]
    if (rankDiff !== 0) return rankDiff

    const pa = a.passRate
    const pb = b.passRate
    if (pa == null && pb == null) {
      /* fall through */
    } else if (pa == null) {
      return 1
    } else if (pb == null) {
      return -1
    } else if (pa !== pb) {
      return pa - pb
    }

    const sa = a.avgScore
    const sb = b.avgScore
    if (sa == null && sb == null) {
      /* fall through */
    } else if (sa == null) {
      return 1
    } else if (sb == null) {
      return -1
    } else if (sa !== sb) {
      return sa - sb
    }

    return trainingOrderIndex(a.number) - trainingOrderIndex(b.number)
  })
  return next
}
