'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useInvitationsStore } from '@/store/invitationsStore';
import { buildCourseAssignableFromMembers } from '@/features/team/lib/courseAssignUtils';
import {
  loadTeamMembers,
  teamMembersQueryKey,
  teamMembersStaleMs,
} from '@/features/team/teamMembersQuery';
import type { AssignedRep } from '@/types/module';

export type AssignableRepsState = {
  reps: AssignedRep[];
  loading: boolean;
  error: string | null;
  pendingInviteCount: number;
  refresh: () => Promise<void>;
};

export function useAssignableReps(externalReps?: AssignedRep[]): AssignableRepsState {
  const pendingInviteCount = useInvitationsStore((s) => s.totalPending);
  const fetchInvitations = useInvitationsStore((s) => s.fetchInvitations);
  const invitationsInitialized = useInvitationsStore((s) => s.initialized);

  const useExternal = Boolean(externalReps?.length);

  const {
    data: members,
    isLoading,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: teamMembersQueryKey,
    queryFn: loadTeamMembers,
    enabled: !useExternal,
    staleTime: teamMembersStaleMs,
    refetchOnMount: 'always',
    retry: 2,
  });

  useEffect(() => {
    if (!invitationsInitialized) {
      void fetchInvitations(false);
    }
  }, [fetchInvitations, invitationsInitialized]);

  const reps = useMemo(() => {
    if (useExternal && externalReps) {
      return externalReps;
    }
    return buildCourseAssignableFromMembers(members ?? []);
  }, [externalReps, members, useExternal]);

  const refresh = useCallback(async () => {
    if (useExternal) return;
    await refetch();
    await fetchInvitations(true);
  }, [fetchInvitations, refetch, useExternal]);

  return {
    reps,
    // Initial load only — background refetch after enroll must not flash the assign modal.
    loading: useExternal ? false : isPending || isLoading,
    error: useExternal ? null : error instanceof Error ? error.message : error ? String(error) : null,
    pendingInviteCount,
    refresh,
  };
}
