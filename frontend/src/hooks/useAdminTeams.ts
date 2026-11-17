'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchCompanyDna } from '@/lib/api/companyDna';
import { resolveOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { fetchTeams, type TeamListItem } from '@/features/teams/api';
import { useAuthStore } from '@/store/authStore';
import type { CompanyDnaWire } from '@/types/companyDna';

export type AdminTeam = {
  id: string;
  name: string;
  color: string;
  repCount: number;
};

const ORG_TEAM_ID = 'all';
const TEAM_COLOR = '#4f8ef7';

export const adminTeamsListQueryKey = ['teams', 'list'] as const;

/** Normalized user IDs for matching team rosters to analytics rows. */
export function teamMemberUserIdSet(members: { user_id: string }[]): Set<string> {
  return new Set(members.map((m) => String(m.user_id).toLowerCase()));
}

function mapTeam(row: TeamListItem): AdminTeam {
  return {
    id: row.id,
    name: row.name,
    color: TEAM_COLOR,
    repCount: row.member_count ?? 0,
  };
}

function orgBucket(name: string, repCount = 0): AdminTeam {
  return {
    id: ORG_TEAM_ID,
    name,
    color: TEAM_COLOR,
    repCount,
  };
}

async function loadTeamsList(): Promise<TeamListItem[]> {
  const res = await fetchTeams();
  if (res.error) throw new Error(res.error || 'Failed to load teams');
  return res.data ?? [];
}

/**
 * Custom teams from `/api/teams` (Team → Teams), plus an org-wide row.
 * Shares React Query key with the Teams tab so creates invalidate dropdowns.
 */
export function useAdminTeams() {
  const authReady = useAuthStore((s) => s.initialized && Boolean(s.user?.id));

  const teamsQuery = useQuery({
    queryKey: adminTeamsListQueryKey,
    queryFn: loadTeamsList,
    enabled: authReady,
    staleTime: 30_000,
    retry: 2,
  });

  const orgLabelQuery = useQuery({
    queryKey: ['admin-teams-org-label'],
    queryFn: async () => {
      const dnaRes = await fetchCompanyDna({ timeoutMs: 8_000 });
      const dna = (dnaRes?.data ?? null) as CompanyDnaWire | null;
      const companyName = resolveOrgDisplayName({
        companyDnaName: dna?.company_name,
        preferDnaName: true,
        fallback: 'Everyone',
      });
      return companyName && companyName !== 'Your company' ? companyName : 'Everyone';
    },
    enabled: authReady,
    staleTime: 5 * 60_000,
  });

  const orgLabel = orgLabelQuery.data ?? 'Everyone';
  const active = (teamsQuery.data ?? []).filter((t) => !t.archived_at);
  const custom = active.map(mapTeam);
  const everyoneCount = custom.reduce((sum, t) => sum + t.repCount, 0);

  const teams: AdminTeam[] = [orgBucket(orgLabel, everyoneCount || 0), ...custom];
  const loading = !authReady || teamsQuery.isPending;

  return {
    teams,
    orgLabel,
    loading,
    error: teamsQuery.error,
    refetch: () => void teamsQuery.refetch(),
    orgTeamId: ORG_TEAM_ID,
  };
}