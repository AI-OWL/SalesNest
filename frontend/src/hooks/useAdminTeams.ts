'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchAdminCohorts, type AdminCohortTeam } from '@/features/hatch-admin/api';

export type AdminTeam = {
  id: string;
  name: string;
  color: string;
  repCount: number;
};

function mapTeam(row: AdminCohortTeam): AdminTeam {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    repCount: row.rep_count,
  };
}

export function useAdminTeams() {
  const [teams, setTeams] = useState<AdminTeam[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminCohorts();
    if (!res.error && res.data?.teams?.length) {
      setTeams(res.data.teams.map(mapTeam));
    } else {
      setTeams([
        { id: 'all', name: 'All teams', color: '#4f8ef7', repCount: 0 },
      ]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { teams, loading, refetch: load };
}
