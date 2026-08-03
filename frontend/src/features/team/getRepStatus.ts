import { humanizeDisplayText } from '@/lib/copy/humanize'

/**
 * Pure rep status decision for Team roster + attention banner.
 * Status checks activity and score independently (high sessions + low score → needs_coaching).
 */

export type RepStatus =
  | 'getting_started'
  | 'not_started'
  | 'inactive'
  | 'needs_coaching'
  | 'overdue'
  | 'on_track'
  | 'certified'

export type RepStatusInput = {
  /** Practice / training session count (all-time from team leaderboard when available). */
  sessionCount: number | null
  /**
   * Measured average score 0 to 100 from Hatch assessments / practice.
   * Null means no scored attempts yet , not the same as a low score.
   */
  averageScore: number | null
  lastActiveAt: string | null
  /** Earliest Hatch enrollment / assignment timestamp when known. */
  enrolledAt: string | null
  /** Profile join date , fallback assignment anchor. */
  joinedAt?: string | null
  /** Hatch enrollment status: enrolled | in_progress | completed | graduated */
  enrollmentStatus?: string | null
  /**
   * Course / assignment due date.
   * FLAG: team progress API + HatchEnrollment model do not expose due_date today , 
   * Overdue will not fire unless callers pass this explicitly.
   */
  dueDate?: string | null
  /** Injectable clock for tests. */
  now?: Date
}

export type RepStatusResult = {
  status: RepStatus
  label: string
  /** Whether this status should surface in the Team attention banner / filter. */
  needsAttention: boolean
}

/** Reuse Part 3 inactivity window , do not redefine elsewhere. */
export const TEAM_INACTIVE_DAYS = 14

/**
 * Score below this → Needs coaching when the rep has valid practice attempts.
 * FLAG: no named product config constant exists; 60 is the established team/analytics
 * convention (SessionsMetrics, team-progress, learn history "On track", etc.).
 */
export const TEAM_COACHING_SCORE_THRESHOLD = 60

/**
 * Days after assignment/join treated as onboarding grace ("Getting started").
 * FLAG: no product grace-period constant found in the codebase , interim default.
 */
export const TEAM_ONBOARDING_GRACE_DAYS = 7

export const REP_STATUS_LABELS: Record<RepStatus, string> = {
  getting_started: 'Getting started',
  not_started: 'Not started',
  inactive: 'Inactive',
  needs_coaching: 'Needs coaching',
  overdue: 'Overdue',
  on_track: 'On track',
  certified: 'Certified',
}

/** Copy-only manager guidance per status , no extra decision logic beyond getRepStatus(). */
export const REP_STATUS_MANAGER_ACTIONS: Record<RepStatus, string> = {
  getting_started: 'Encourage first practice',
  not_started: 'Open profile or send reminder',
  inactive: 'Reach out and reactivate',
  needs_coaching: 'Review sessions and coach skill gap',
  overdue: 'Reassign priority or intervene',
  on_track: 'Continue current plan',
  certified: 'Maintain or advance training',
}

export function managerActionForStatus(status: RepStatus): string {
  return humanizeDisplayText(REP_STATUS_MANAGER_ACTIONS[status])
}

function statusLabel(status: RepStatus): string {
  return humanizeDisplayText(REP_STATUS_LABELS[status])
}

function daysBetween(iso: string, now: Date): number {
  return (now.getTime() - new Date(iso).getTime()) / 86_400_000
}

function hasValidPracticeAttempts(input: RepStatusInput): boolean {
  const sessions = input.sessionCount ?? 0
  if (sessions > 0) return true
  // Scored Hatch work without a leaderboard session row still counts as an attempt
  return input.averageScore != null && input.averageScore > 0
}

function assignmentAnchor(input: RepStatusInput): string | null {
  return input.enrolledAt ?? input.joinedAt ?? null
}

function isPastDue(input: RepStatusInput, now: Date): boolean {
  if (!input.dueDate) return false
  try {
    return now.getTime() > new Date(input.dueDate).getTime()
  } catch {
    return false
  }
}

function isRequirementComplete(input: RepStatusInput): boolean {
  const status = (input.enrollmentStatus ?? '').toLowerCase()
  return status === 'graduated' || status === 'completed'
}

/**
 * Decide a single roster status for a rep.
 * Order matters: Certified → Needs coaching (score) → Overdue → Inactive →
 * Getting started / Not started → On track.
 */
export function getRepStatus(input: RepStatusInput): RepStatusResult {
  const now = input.now ?? new Date()
  const enrollment = (input.enrollmentStatus ?? '').toLowerCase()

  if (enrollment === 'graduated') {
    return { status: 'certified', label: statusLabel('certified'), needsAttention: false }
  }

  const practiced = hasValidPracticeAttempts(input)
  const score = input.averageScore

  // KEY RULE: activity and score are independent , high sessions + low score = needs coaching
  // (evaluated before Inactive so volume does not mask a coaching need).
  if (practiced && score != null && score < TEAM_COACHING_SCORE_THRESHOLD) {
    return {
      status: 'needs_coaching',
      label: statusLabel('needs_coaching'),
      needsAttention: true,
    }
  }

  // Overdue requires a real due date , do not invent one from inactivity alone.
  if (isPastDue(input, now) && !isRequirementComplete(input)) {
    return { status: 'overdue', label: statusLabel('overdue'), needsAttention: true }
  }

  if (practiced) {
    if (input.lastActiveAt) {
      try {
        if (daysBetween(input.lastActiveAt, now) > TEAM_INACTIVE_DAYS) {
          return { status: 'inactive', label: statusLabel('inactive'), needsAttention: true }
        }
      } catch {
        /* fall through to on_track */
      }
    }
    return { status: 'on_track', label: statusLabel('on_track'), needsAttention: false }
  }

  // Zero valid practice attempts
  const anchor = assignmentAnchor(input)
  if (anchor) {
    try {
      const days = daysBetween(anchor, now)
      if (days <= TEAM_ONBOARDING_GRACE_DAYS) {
        return {
          status: 'getting_started',
          label: statusLabel('getting_started'),
          needsAttention: false,
        }
      }
      if (days > TEAM_INACTIVE_DAYS) {
        // No due_date: past inactivity window with no practice → Inactive (not fabricated Overdue)
        return { status: 'inactive', label: statusLabel('inactive'), needsAttention: true }
      }
    } catch {
      /* fall through */
    }
  }

  return { status: 'not_started', label: statusLabel('not_started'), needsAttention: false }
}

/** Map status → attention-banner buckets (low score vs inactivity). */
export function attentionBucketsFromStatus(status: RepStatus): {
  lowSkill: boolean
  inactive14d: boolean
} {
  return {
    lowSkill: status === 'needs_coaching',
    inactive14d: status === 'inactive' || status === 'overdue',
  }
}
