'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchLabPageData } from '@/lib/api/labFetch';
import type { LabPageData } from '@/lib/types/lab';
import { Button } from '@/components/ui/button';
import { ModuleLibraryExperience } from '@/features/module-library/ModuleLibraryExperience';

export function ModuleLibraryPage() {
  const [data, setData] = useState<LabPageData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    const r = await fetchLabPageData();
    setLoading(false);
    if (r.error || !r.data) {
      setErr(r.error || 'Unable to load modules');
      setData(null);
      return;
    }
    setData(r.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="sn-module-library ml-shell flex flex-1 items-center justify-center" style={{ background: 'var(--ml-bg)' }}>
        <p className="text-sm" style={{ color: 'var(--ml-t3)' }}>
          Loading library…
        </p>
      </div>
    );
  }

  if (err && !data) {
    return (
      <div className="sn-module-library ml-shell flex flex-1 flex-col items-center justify-center gap-4 px-4" style={{ background: 'var(--ml-bg)' }}>
        <p className="text-sm" style={{ color: 'var(--ml-t3)' }}>
          {err}
        </p>
        <Button type="button" variant="outline" onClick={() => void load()}>
          Retry
        </Button>
      </div>
    );
  }

  return <ModuleLibraryExperience modules={data?.modules ?? []} />;
}
