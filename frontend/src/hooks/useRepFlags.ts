'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchRepFlags, postRepFlag } from '@/features/hatch-admin/api';

export function useRepFlags() {
  const [flaggedRepIds, setFlaggedRepIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchRepFlags();
    if (!res.error && res.data) {
      setFlaggedRepIds(new Set(res.data.flagged_rep_ids ?? []));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const flagRep = useCallback(async (repId: string, reason = 'coaching') => {
    const res = await postRepFlag(repId, reason);
    if (!res.error) {
      setFlaggedRepIds((prev) => new Set(prev).add(repId));
      return { ok: true as const };
    }
    return { ok: false as const, error: res.error };
  }, []);

  return { flaggedRepIds, loading, flagRep, refetch: load };
}
