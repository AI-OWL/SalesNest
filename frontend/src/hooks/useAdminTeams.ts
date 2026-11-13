'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchCompanyDna } from '@/lib/api/companyDna';
import { resolveOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { fetchTeams, type TeamListItem } from '@/features/teams/api';
import type { CompanyDnaWire } from '@/types/companyDna';

export type AdminTeam = {
  id: string;
  name: string;
  color: string;
  repCount: number;
};

const ORG_TEAM_ID = 'all';
const TEAM_COLOR = '#4f8ef7';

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

/**
 * Real custom teams from `/api/teams`, plus an org-wide default bucket
 * labeled with the dealership / company / branch name.
 */
export function useAdminTeams() {
  const [teams, setTeams] = useState<AdminTeam[]>([
    orgBucket('Everyone'),
  ]);
  const [orgLabel, setOrgLabel] = useState('Everyone');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [teamsRes, dnaRes] = await Promise.all([
      fetchTeams(),
      fetchCompanyDna({ timeoutMs: 8_000 }),
    ]);

    const dna = (dnaRes?.data ?? null) as CompanyDnaWire | null;
    const companyName = resolveOrgDisplayName({
      companyDnaName: dna?.company_name,
      preferDnaName: true,
      fallback: 'Everyone',
    });
    const label =
      companyName && companyName !== 'Your company' ? companyName : 'Everyone';
    setOrgLabel(label);

    const active = (teamsRes.data ?? []).filter((t) => !t.archived_at);
    const custom = active.map(mapTeam);
    const everyoneCount = custom.reduce((sum, t) => sum + t.repCount, 0);

    setTeams([orgBucket(label, everyoneCount || 0), ...custom]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { teams, orgLabel, loading, refetch: load, orgTeamId: ORG_TEAM_ID };
}
