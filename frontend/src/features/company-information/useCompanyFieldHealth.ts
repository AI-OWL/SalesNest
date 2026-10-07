'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchFieldHealth, type OrgCompanyHealth } from '@/lib/api/companyInformation';

/** Org field health for admins; `enabled=false` skips the request (reps get 403). */
export function useCompanyFieldHealth(enabled: boolean) {
  const [health, setHealth] = useState<OrgCompanyHealth | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const { data, error: err } = await fetchFieldHealth();
    setLoading(false);
    if (err || !data) {
      setError(err ?? 'Could not load field health.');
      return;
    }
    setError(null);
    setHealth(data);
  }, [enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { health, error, loading, reload };
}
