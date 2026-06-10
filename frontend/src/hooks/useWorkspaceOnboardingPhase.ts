'use client';

import { useEffect, useMemo, useState } from 'react';
import { getTeamMembers } from '@/features/settings/api';
import { useInvitationsStore } from '@/store/invitationsStore';
import {
  resolveWorkspaceOnboardingPhase,
  type WorkspaceOnboardingPhase,
  type WorkspaceOnboardingSignals,
} from '@/lib/workspace/workspaceOnboardingCta';

type WorkspaceOnboardingOverrides = {
  totalEnrolled?: number;
  moduleCount?: number;
  hasRepAnalyticsData?: boolean;
};

export function useWorkspaceOnboardingPhase(overrides: WorkspaceOnboardingOverrides = {}) {
  const { invitations, fetchInvitations } = useInvitationsStore();
  const [rosterMemberCount, setRosterMemberCount] = useState<number | null>(null);

  useEffect(() => {
    void fetchInvitations(true);
  }, [fetchInvitations]);

  useEffect(() => {
    let cancelled = false;
    void getTeamMembers().then(({ data }) => {
      if (cancelled) return;
      const members = data?.members ?? [];
      setRosterMemberCount(members.filter((m) => !m.is_current_user).length);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const pendingInviteCount = useMemo(
    () => (invitations ?? []).filter((i) => i.status === 'pending').length,
    [invitations],
  );

  const { totalEnrolled, moduleCount, hasRepAnalyticsData } = overrides;

  const phase: WorkspaceOnboardingPhase = useMemo(
    () =>
      resolveWorkspaceOnboardingPhase({
        rosterMemberCount,
        pendingInviteCount,
        totalEnrolled,
        moduleCount,
        hasRepAnalyticsData,
      }),
    [
      rosterMemberCount,
      pendingInviteCount,
      totalEnrolled,
      moduleCount,
      hasRepAnalyticsData,
    ],
  );

  return {
    phase,
    rosterMemberCount,
    pendingInviteCount,
    rosterLoading: rosterMemberCount === null,
  };
}
