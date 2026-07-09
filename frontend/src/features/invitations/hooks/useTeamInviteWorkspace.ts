'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { isInvitationPending } from '@/features/invitations/api';
import type { TeamInviteActivityTab } from '@/features/invitations/types/teamInviteWorkspace';
import { getTeamMembers, type TeamMember } from '@/features/settings/api';
import { isRepRole } from '@/features/team/teamMemberUtils';
import { useInvitationsStore } from '@/store/invitationsStore';

export function useTeamInviteWorkspace(presetInviteEmail?: string | null) {
  const {
    invitations,
    paywallStatus,
    sending,
    loading: invitesLoading,
    error,
    successMessage,
    fetchInvitations,
    sendInvitations,
    revokeInvitation,
    checkPaywall,
    clearSuccess,
  } = useInvitationsStore();

  const [members, setMembers] = useState<TeamMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [activityTab, setActivityTab] = useState<TeamInviteActivityTab>('roster');
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    setMembersLoading(true);
    const { data } = await getTeamMembers();
    setMembers(data?.members ?? []);
    setMembersLoading(false);
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadMembers(), fetchInvitations(true), checkPaywall()]);
  }, [loadMembers, fetchInvitations, checkPaywall]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!presetInviteEmail?.trim()) return;
    window.setTimeout(() => {
      document.getElementById('team-invite-email-input')?.focus();
    }, 100);
  }, [presetInviteEmail]);

  useEffect(() => {
    if (!successMessage) return;
    void loadMembers();
    const t = window.setTimeout(() => clearSuccess(), 9000);
    return () => window.clearTimeout(t);
  }, [successMessage, clearSuccess, loadMembers]);

  const pendingInvites = useMemo(
    () => invitations.filter((invite) => isInvitationPending(invite)),
    [invitations],
  );

  const recentInvites = useMemo(
    () =>
      [...invitations]
        .filter((invite) => invite.invite_type === 'email')
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [invitations],
  );

  const rosterMembers = useMemo(
    () => members.filter((member) => !member.is_current_user),
    [members],
  );

  const repCount = useMemo(
    () => members.filter((member) => isRepRole(member.role)).length,
    [members],
  );

  useEffect(() => {
    if (rosterMembers.length === 0 && pendingInvites.length > 0) {
      setActivityTab('pending');
    }
  }, [rosterMembers.length, pendingInvites.length]);

  const handleResend = useCallback(
    async (inviteId: string) => {
      const invite = invitations.find((item) => item.id === inviteId);
      if (!invite) return;
      setResendingId(inviteId);
      try {
        await sendInvitations([invite.email], invite.role || 'salesrep');
        await refreshAll();
      } finally {
        setResendingId(null);
      }
    },
    [invitations, sendInvitations, refreshAll],
  );

  const handleRevoke = useCallback(
    async (inviteId: string) => {
      setRevokingId(inviteId);
      try {
        await revokeInvitation(inviteId);
        await refreshAll();
      } finally {
        setRevokingId(null);
      }
    },
    [revokeInvitation, refreshAll],
  );

  return {
    activityTab,
    setActivityTab,
    clearSuccess,
    error,
    handleResend,
    handleRevoke,
    invitesLoading,
    membersLoading,
    pageLoading: membersLoading || invitesLoading,
    paywallStatus,
    pendingInvites,
    presetInviteEmail,
    recentInvites,
    repCount,
    resendingId,
    revokingId,
    rosterMembers,
    sendInvitations,
    sending,
    successMessage,
  };
}
