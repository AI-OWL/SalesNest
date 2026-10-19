'use client';

import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getTeamMembers } from '@/features/settings/api';
import { useInvitationsStore } from '@/store/invitationsStore';
import {
  resolveWorkspaceOnboardingPhase,
  repProgressEmptyActionPhase,
  hasWorkspaceTeam,
  type WorkspaceOnboardingPhase,
  type WorkspaceOnboardingSignals,
} from '@/lib/workspace/workspaceOnboardingCta';

const TEAM_ROSTER_QUERY_KEY = ['workspace', 'team-roster-count'] as const;

type WorkspaceOnboardingOverrides = {
  totalEnrolled?: number;
  moduleCount?: number;
  hasRepAnalyticsData?: boolean;
};

async function fetchRosterMemberCount(): Promise<number> {
  const { data } = await getTeamMembers();
  const members = data?.members ?? [];
  return members.filter((m) => !m.is_current_user).length;
}

export function useWorkspaceOnboardingPhase(overrides: WorkspaceOnboardingOverrides = {}) {
  const { invitations, fetchInvitations, initialized: invitationsInitialized } = useInvitationsStore();

  useEffect(() => {
    if (!invitationsInitialized) {
      void fetchInvitations(false);
    }
  }, [fetchInvitations, invitationsInitialized]);

  const {
    data: rosterMemberCount,
    isFetching: rosterFetching,
    isPending: rosterPending,
  } = useQuery({
    queryKey: TEAM_ROSTER_QUERY_KEY,
    queryFn: fetchRosterMemberCount,
    staleTime: 5 * 60_000,
    gcTime: 30 * 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const pendingInviteCount = useMemo(
    () => (invitations ?? []).filter((i) => i.status === 'pending').length,
    [invitations],
  );

  const { totalEnrolled, moduleCount, hasRepAnalyticsData } = overrides;

  const signals: WorkspaceOnboardingSignals = useMemo(
    () => ({
      // null while first load — do not treat as "0 teammates" on revisit.
      rosterMemberCount: rosterPending && rosterMemberCount == null ? null : (rosterMemberCount ?? 0),
      pendingInviteCount: invitationsInitialized ? pendingInviteCount : 0,
      totalEnrolled,
      moduleCount,
      hasRepAnalyticsData,
    }),
    [
      rosterMemberCount,
      rosterPending,
      pendingInviteCount,
      invitationsInitialized,
      totalEnrolled,
      moduleCount,
      hasRepAnalyticsData,
    ],
  );

  const phase: WorkspaceOnboardingPhase = useMemo(
    () => resolveWorkspaceOnboardingPhase(signals),
    [signals],
  );

  const repProgressActionPhase = repProgressEmptyActionPhase(signals);

  /** True once background refresh finished — buttons render immediately regardless. */
  const onboardingReady = !rosterPending && !rosterFetching && invitationsInitialized;

  return {
    phase,
    onboardingReady,
    rosterMemberCount: rosterMemberCount ?? 0,
    pendingInviteCount,
    rosterLoading: rosterPending || rosterFetching,
    hasTeam: hasWorkspaceTeam(signals),
    repProgressActionPhase,
  };
}
