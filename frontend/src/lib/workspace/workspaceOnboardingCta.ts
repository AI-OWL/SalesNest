/**
 * Owner/admin empty states: one primary next step — invite team, create course, or assign course.
 */

import type { HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';

export type WorkspaceOnboardingPhase = 'invite_team' | 'create_course' | 'assign_course' | 'active';

/** Minimum days a course should be active with rep activity before completion alerts surface. */
export const COURSE_COMPLETION_ATTENTION_MIN_ACTIVE_DAYS = 14;

const MS_PER_DAY = 86_400_000;

export type WorkspaceSetupAttentionItem = {
  id: string;
  title: string;
  detail: string;
  href: string;
};

export type CourseCompletionAttentionSignals = {
  onboardingPhase?: WorkspaceOnboardingPhase;
  teamAnalytics: TeamAnalyticsLite;
  totalEnrolled?: number;
  inProgress?: number;
  completed?: number;
  graduated?: number;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
};

function parseIsoTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? ts : null;
}

function daysSinceTimestamp(ts: number, nowMs = Date.now()): number {
  return Math.floor((nowMs - ts) / MS_PER_DAY);
}

function heatmapEngagedUserIds(teamAnalytics: TeamAnalyticsLite): Set<string> {
  const engaged = new Set<string>();
  for (const cell of teamAnalytics?.heatmap ?? []) {
    const status = String(cell.status || '').toLowerCase();
    if (status === 'passed' || status === 'failed' || status === 'in_progress') {
      engaged.add(cell.user_id);
    }
  }
  return engaged;
}

/** Reps have started modules or otherwise produced trackable learning activity. */
export function hasMeasurableRepActivity(signals: CourseCompletionAttentionSignals): boolean {
  const engagedUserIds = heatmapEngagedUserIds(signals.teamAnalytics);
  if (engagedUserIds.size > 0) return true;

  const inProgress = signals.inProgress ?? 0;
  const completed = signals.completed ?? 0;
  const graduated = signals.graduated ?? 0;
  if (inProgress + completed + graduated > 0) return true;

  for (const rep of signals.enrolledProgressReps ?? []) {
    if ((rep.completed_modules ?? 0) > 0) return true;
    if ((rep.progress_percent ?? 0) > 0) return true;
    if (rep.last_active_at) return true;
    if (rep.user_id && engagedUserIds.has(rep.user_id)) return true;
  }

  return false;
}

function earliestActivityTimestamp(signals: CourseCompletionAttentionSignals): number | null {
  const engagedUserIds = heatmapEngagedUserIds(signals.teamAnalytics);
  const candidates: number[] = [];

  for (const rep of signals.enrolledProgressReps ?? []) {
    const hasActivity =
      engagedUserIds.has(rep.user_id) ||
      (rep.completed_modules ?? 0) > 0 ||
      (rep.progress_percent ?? 0) > 0 ||
      Boolean(rep.last_active_at);
    if (!hasActivity) continue;
    const ts = parseIsoTimestamp(rep.last_active_at) ?? parseIsoTimestamp(rep.enrolled_at);
    if (ts != null) candidates.push(ts);
  }

  for (const point of signals.teamAnalytics?.completion_over_time ?? []) {
    if ((point.completion_pct ?? 0) <= 0) continue;
    const ts = parseIsoTimestamp(point.date);
    if (ts != null) candidates.push(ts);
  }

  if (!candidates.length) return null;
  return Math.min(...candidates);
}

export function daysSinceCourseActivityStarted(signals: CourseCompletionAttentionSignals): number | null {
  const earliest = earliestActivityTimestamp(signals);
  if (earliest == null) return null;
  return daysSinceTimestamp(earliest);
}

/** Course completion alerts require onboarding to be active, rep activity, and a 14-day runway. */
export function shouldShowCourseCompletionAttention(signals: CourseCompletionAttentionSignals): boolean {
  if (signals.onboardingPhase && signals.onboardingPhase !== 'active') return false;
  if (!hasMeasurableRepActivity(signals)) return false;

  const activeDays = daysSinceCourseActivityStarted(signals);
  return activeDays != null && activeDays >= COURSE_COMPLETION_ATTENTION_MIN_ACTIVE_DAYS;
}

/** Setup CTAs for new workspaces — replaces premature completion alerts. */
export function buildWorkspaceSetupAttentionItems(
  onboardingPhase: WorkspaceOnboardingPhase | undefined,
  moduleCount: number,
): WorkspaceSetupAttentionItem[] {
  if (!onboardingPhase || onboardingPhase === 'active') return [];

  const items: WorkspaceSetupAttentionItem[] = [];

  if (onboardingPhase === 'invite_team') {
    items.push({
      id: 'setup-invite-rep',
      title: 'Invite your first rep',
      detail: 'Add teammates so you can assign training and track progress.',
      href: '/team/invite',
    });
    return items;
  }

  if (moduleCount === 0 || onboardingPhase === 'create_course') {
    items.push({
      id: 'setup-first-lesson',
      title: 'Generate your first lesson',
      detail: 'Turn Company Information into a practice lesson for your team.',
      href: '/library/create',
    });
  }

  if (onboardingPhase === 'assign_course') {
    items.push({
      id: 'setup-assign-course',
      title: 'Assign a course to your team',
      detail: 'Your reps have joined — assign a course from Library to start practice.',
      href: '/library?tab=courses',
    });
  }

  return items;
}

export type WorkspaceOnboardingSignals = {
  /** Teammates on roster excluding the current user. `null` while loading. */
  rosterMemberCount?: number | null;
  pendingInviteCount?: number;
  totalEnrolled?: number;
  moduleCount?: number;
  hasRepAnalyticsData?: boolean;
};

export function resolveWorkspaceOnboardingPhase(
  signals: WorkspaceOnboardingSignals,
): WorkspaceOnboardingPhase {
  const rosterUnknown = signals.rosterMemberCount == null;
  const roster = signals.rosterMemberCount ?? 0;
  const enrolled = signals.totalEnrolled ?? 0;
  const modules = signals.moduleCount ?? 0;
  const hasLearnerData =
    (signals.hasRepAnalyticsData ?? false) || enrolled > 0;

  if (hasLearnerData) return 'active';

  // Roster still loading — do not flash "No teammates yet".
  if (rosterUnknown) return modules === 0 ? 'create_course' : 'assign_course';

  // Pending email invites ≠ joined teammates — wait for accept before assign/create flows.
  if (roster === 0) return 'invite_team';
  if (modules === 0) return 'create_course';
  return 'assign_course';
}

export function hasWorkspaceTeam(
  signals: Pick<WorkspaceOnboardingSignals, 'rosterMemberCount' | 'pendingInviteCount'>,
): boolean {
  return (signals.rosterMemberCount ?? 0) > 0;
}

/** Rep-progress / module empty panels: invite team vs assign course (ignores enrolled analytics). */
export function repProgressEmptyActionPhase(
  signals: Pick<WorkspaceOnboardingSignals, 'rosterMemberCount' | 'pendingInviteCount'>,
): 'invite_team' | 'assign_course' {
  return hasWorkspaceTeam(signals) ? 'assign_course' : 'invite_team';
}

/** Analytics + rep-progress empty states: skip create-course step in favor of assign. */
export function onboardingAssignCtaPhase(phase: WorkspaceOnboardingPhase): WorkspaceOnboardingPhase {
  return phase === 'create_course' ? 'assign_course' : phase;
}

export function workspaceEmptyStateCopy(
  phase: WorkspaceOnboardingPhase,
  options?: { pendingInviteCount?: number },
): {
  title: string;
  description: string;
} {
  const pending = options?.pendingInviteCount ?? 0;

  switch (phase) {
    case 'invite_team':
      if (pending > 0) {
        return {
          title: 'Waiting for teammates to join',
          description: `You have ${pending} pending invite${pending !== 1 ? 's' : ''}. Reps will appear on Team once they accept — then assign a course to start practice.`,
        };
      }
      return {
        title: 'No teammates yet',
        description:
          'Invite reps and managers to your workspace. After they join, assign a course so progress and analytics appear here.',
      };
    case 'create_course':
      return {
        title: 'Create your first course',
        description:
          'Your team is on the roster. Build a training course from Company Information, then assign it to reps.',
      };
    case 'assign_course':
      return {
        title: 'Assign a course to your team',
        description:
          'Your team has joined the workspace. Assign a course so reps can practice and you can track progress here.',
      };
    default:
      return { title: '', description: '' };
  }
}
