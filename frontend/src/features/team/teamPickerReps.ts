import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { TeamMember } from '@/features/settings/api';
import { fetchPickerReps, type PickerRep } from '@/features/teams/api';
import { isRepRole } from '@/features/team/teamMemberUtils';
import { loadTeamMembers, teamMembersQueryKey, teamMembersStaleMs } from '@/features/team/teamMembersQuery';

export function settingsMemberToPickerRep(member: TeamMember): PickerRep {
  return {
    user_id: member.id,
    full_name: member.full_name,
    email: member.email,
    role: member.role,
    modules_completed: 0,
    modules_total: 0,
  };
}

function matchesRepSearch(rep: PickerRep, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const name = (rep.full_name || '').toLowerCase();
  const email = (rep.email || '').toLowerCase();
  return name.includes(q) || email.includes(q);
}

/**
 * Team creation / add-members must use the same people as Members tab
 * (`/api/settings/team/members`). The teams metrics picker can lag or fail;
 * workspace roster is the source of truth; picker enriches metrics when available.
 */
export function useWorkspaceSalesRepsForPicker(search: string, enabled = true) {
  const rosterQuery = useQuery({
    queryKey: teamMembersQueryKey,
    queryFn: loadTeamMembers,
    enabled,
    staleTime: teamMembersStaleMs,
  });

  const pickerQuery = useQuery({
    queryKey: ['teams', 'picker', 'workspace-merge', search],
    queryFn: async () => {
      const res = await fetchPickerReps({
        search: search.trim() || undefined,
        page: 1,
        page_size: 100,
      });
      if (res.error) throw new Error(res.error || 'Failed to load reps');
      return res.data!;
    },
    enabled,
    placeholderData: keepPreviousData,
    retry: 1,
  });

  const items = useMemo(() => {
    const rosterReps = (rosterQuery.data ?? []).filter((m) => isRepRole(m.role));
    const fromRoster = rosterReps.map(settingsMemberToPickerRep);
    const pickerItems = pickerQuery.data?.items ?? [];
    if (fromRoster.length === 0 && pickerItems.length > 0) {
      return pickerItems.filter((rep) => matchesRepSearch(rep, search));
    }
    const metrics = new Map(pickerItems.map((p) => [p.user_id, p]));
    const merged = fromRoster.map((base) => {
      const hit = metrics.get(base.user_id);
      return hit ? { ...base, ...hit } : base;
    });
    return merged.filter((rep) => matchesRepSearch(rep, search));
  }, [rosterQuery.data, pickerQuery.data, search]);

  const workspaceRepCount = useMemo(
    () => (rosterQuery.data ?? []).filter((m) => isRepRole(m.role)).length,
    [rosterQuery.data],
  );

  return {
    items,
    workspaceRepCount,
    isLoading: rosterQuery.isLoading,
    rosterError: rosterQuery.error,
    pickerError: pickerQuery.error,
    /** True only when workspace roster has zero sales reps (not when picker alone is empty). */
    emptyWorkspace:
      !rosterQuery.isLoading &&
      workspaceRepCount === 0 &&
      (pickerQuery.data?.total ?? 0) === 0,
  };
}