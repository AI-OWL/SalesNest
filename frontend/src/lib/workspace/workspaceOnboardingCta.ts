/**
 * Owner/admin empty states: one primary next step — invite team, create course, or assign course.
 */

export type WorkspaceOnboardingPhase = 'invite_team' | 'create_course' | 'assign_course' | 'active';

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
  const roster = signals.rosterMemberCount ?? 0;
  const pending = signals.pendingInviteCount ?? 0;
  const enrolled = signals.totalEnrolled ?? 0;
  const modules = signals.moduleCount ?? 0;
  const hasLearnerData =
    (signals.hasRepAnalyticsData ?? false) || enrolled > 0;

  if (hasLearnerData) return 'active';

  const hasTeam = roster > 0 || pending > 0;
  if (!hasTeam) return 'invite_team';
  if (modules === 0) return 'create_course';
  return 'assign_course';
}

export function hasWorkspaceTeam(
  signals: Pick<WorkspaceOnboardingSignals, 'rosterMemberCount' | 'pendingInviteCount'>,
): boolean {
  const roster = signals.rosterMemberCount ?? 0;
  const pending = signals.pendingInviteCount ?? 0;
  return roster > 0 || pending > 0;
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

export function workspaceEmptyStateCopy(phase: WorkspaceOnboardingPhase): {
  title: string;
  description: string;
} {
  switch (phase) {
    case 'invite_team':
      return {
        title: 'No teammates yet',
        description:
          'Invite reps and managers to your workspace. After they join, assign a course so progress and analytics appear here.',
      };
    case 'create_course':
      return {
        title: 'Create your first course',
        description:
          'Your team is on the roster. Build a training course from Company DNA, then assign it to reps.',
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
