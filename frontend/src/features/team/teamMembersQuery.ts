import { getTeamMembers } from '@/features/settings/api';
import type { TeamMember } from '@/features/settings/api';

export const teamMembersQueryKey = ['team-members'] as const;

/** Warm cache for assign-course modal and team tab (60s). */
export const teamMembersStaleMs = 60_000;

export async function loadTeamMembers(): Promise<TeamMember[]> {
  const res = await getTeamMembers();
  if (res.error) {
    throw new Error(res.error);
  }
  return res.data?.members ?? [];
}
