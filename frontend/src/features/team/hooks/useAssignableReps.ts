'use client';

import { useCallback, useEffect, useState } from 'react';
import { isInvitationPending, listInvitations } from '@/features/invitations/api';
import { getTeamMembers } from '@/features/settings/api';
import { buildCourseAssignableFromMembers } from '@/features/team/lib/courseAssignUtils';
import type { AssignedRep } from '@/types/module';

export type AssignableRepsState = {
  reps: AssignedRep[];
  loading: boolean;
  error: string | null;
  pendingInviteCount: number;
  refresh: () => Promise<void>;
};

export function useAssignableReps(externalReps?: AssignedRep[]): AssignableRepsState {
  const [reps, setReps] = useState<AssignedRep[]>(externalReps ?? []);
  const [loading, setLoading] = useState(!externalReps?.length);
  const [error, setError] = useState<string | null>(null);
  const [pendingInviteCount, setPendingInviteCount] = useState(0);

  const refresh = useCallback(async () => {
    if (externalReps?.length) {
      setReps(externalReps);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const [membersRes, invitesRes] = await Promise.all([getTeamMembers(), listInvitations()]);

    if (membersRes.error) {
      setReps([]);
      setError(membersRes.error);
      setLoading(false);
      return;
    }

    const members = membersRes.data?.members ?? [];
    setReps(buildCourseAssignableFromMembers(members));

    if (!invitesRes.error && invitesRes.data) {
      const pending = invitesRes.data.invitations.filter((invite) => isInvitationPending(invite)).length;
      setPendingInviteCount(pending);
    } else {
      setPendingInviteCount(invitesRes.data?.total_pending ?? 0);
    }

    setLoading(false);
  }, [externalReps]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (externalReps?.length) {
      setReps(externalReps);
      setLoading(false);
    }
  }, [externalReps]);

  return { reps, loading, error, pendingInviteCount, refresh };
}
