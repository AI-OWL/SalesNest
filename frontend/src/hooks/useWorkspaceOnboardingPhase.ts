'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { getTeamMembers } from '@/features/settings/api';
import { useInvitationsStore } from '@/store/invitationsStore';
import {
  resolveWorkspaceOnboardingPhase,
  repProgressEmptyActionPhase,
  hasWorkspaceTeam,
  type WorkspaceOnboardingPhase,
  type WorkspaceOnboardingSignals,
} from '@/lib/workspace/workspaceOnboardingCta';

type WorkspaceOnboardingOverrides = {
  totalEnrolled?: number;
  moduleCount?: number;
  hasRepAnalyticsData?: boolean;
};

export function useWorkspaceOnboardingPhase(overrides: WorkspaceOnboardingOverrides = {}) {
  const { invitations, fetchInvitations, initialized: invitationsInitialized } = useInvitationsStore();
  const [rosterMemberCount, setRosterMemberCount] = useState<number | null>(null);

  useEffect(() => {
    void fetchInvitations(true);
  }, [fetchInvitations]);

  const refreshRoster = useCallback(() => {
    void getTeamMembers()
      .then(({ data }) => {
        const members = data?.members ?? [];
        setRosterMemberCount(members.filter((m) => !m.is_current_user).length);
      })
      .catch(() => setRosterMemberCount(0));
    void fetchInvitations(true);
  }, [fetchInvitations]);

  useEffect(() => {
    refreshRoster();
  }, [refreshRoster]);

  useEffect(() => {
    const onFocus = () => refreshRoster();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshRoster]);

  const pendingInviteCount = useMemo(
    () => (invitations ?? []).filter((i) => i.status === 'pending').length,
    [invitations],
  );

  const { totalEnrolled, moduleCount, hasRepAnalyticsData } = overrides;

  const onboardingReady = rosterMemberCount !== null && invitationsInitialized;

  const phase: WorkspaceOnboardingPhase | null = useMemo(() => {
    if (!onboardingReady) return null;
    return resolveWorkspaceOnboardingPhase({
      rosterMemberCount,
      pendingInviteCount,
      totalEnrolled,
      moduleCount,
      hasRepAnalyticsData,
    });
  }, [
    onboardingReady,
    rosterMemberCount,
    pendingInviteCount,
    totalEnrolled,
    moduleCount,
    hasRepAnalyticsData,
  ]);

  const repProgressActionPhase = onboardingReady
    ? repProgressEmptyActionPhase({ rosterMemberCount, pendingInviteCount })
    : null;

  return {
    phase,
    onboardingReady,
    rosterMemberCount,
    pendingInviteCount,
    rosterLoading: !onboardingReady,
    hasTeam: onboardingReady && hasWorkspaceTeam({ rosterMemberCount, pendingInviteCount }),
    repProgressActionPhase,
  };
}
