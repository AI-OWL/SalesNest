'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { fetchHatchAdminProgress, type HatchRepProgressRow } from '@/features/hatch-admin/api';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { hatchElevatedCard, hatchSectionSurface } from '@/components/hatch/hatchUiTokens';

export default function HatchAdminProgressPage() {
  const [data, setData] = useState<{
    reps: HatchRepProgressRow[];
    total_enrolled: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetchHatchAdminProgress();
      if (cancelled) return;
      if (res.error || !res.data) {
        setError(res.error || 'Could not load progress');
        setLoading(false);
        return;
      }
      setData({
        reps: res.data.reps || [],
        total_enrolled: res.data.total_enrolled ?? 0,
      });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground gap-2">
        <Loader2 className="h-8 w-8 animate-spin" />
        Loading…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="text-center py-16 space-y-4">
        <p className="text-destructive text-sm">{error || 'No data'}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Retry
        </Button>
      </div>
    );
  }

  const totalModules =
    data.reps.length > 0 ? Math.max(...data.reps.map((r) => r.total_modules || 0), 1) : 1;
  const avgCompletion =
    data.reps.length > 0
      ? Math.round(
          data.reps.reduce((a, r) => a + (r.progress_percent || 0), 0) / data.reps.length,
        )
      : 0;
  const avgScore =
    data.reps.length > 0
      ? Math.round(
          data.reps.reduce((a, r) => a + (r.avg_score ?? 0), 0) / data.reps.length,
        )
      : 0;

  return (
    <div className="space-y-8 overflow-visible">
      <HatchPageHeader
        badge="Progress"
        title="Team progress"
        description="Enrollment-based progress through the published Hatch course."
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: 'Enrolled', value: data.total_enrolled },
          { label: 'Avg completion', value: `${avgCompletion}%` },
          { label: 'Typical modules', value: totalModules },
          { label: 'Avg score', value: avgScore },
        ].map((s) => (
          <div key={s.label} className={hatchElevatedCard('space-y-1 p-4')}>
            <p className="text-2xl font-semibold text-foreground">{s.value}</p>
            <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {s.label}
            </p>
          </div>
        ))}
      </div>

      <div className={hatchSectionSurface('overflow-hidden p-0')}>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Rep
              </th>
              <th className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Progress
              </th>
              <th className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Modules
              </th>
              <th className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Avg score
              </th>
              <th className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Last active
              </th>
            </tr>
          </thead>
          <tbody>
            {data.reps.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                  No enrollments yet. Publish a course and invite reps to see progress here.
                </td>
              </tr>
            ) : (
              data.reps.map((rep) => {
                const name = rep.full_name?.trim() || rep.email || 'User';
                const pct = Math.round(rep.progress_percent || 0);
                const score = rep.avg_score ?? 0;
                const scoreColor =
                  score >= 75 ? '#22C55E' : score >= 55 ? '#F59E0B' : score > 0 ? '#EF4444' : undefined;
                return (
                  <tr key={rep.user_id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                          style={{ background: 'var(--sn-red)' }}
                        >
                          {(name[0] || '?').toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">{name}</p>
                          {rep.email && (
                            <p className="text-[11px] text-muted-foreground truncate">{rep.email}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 max-w-[140px]">
                        <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs tabular-nums text-muted-foreground w-8">{pct}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground tabular-nums">
                      {rep.completed_modules ?? 0}/{rep.total_modules ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium tabular-nums" style={{ color: scoreColor }}>
                        {score > 0 ? score : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {rep.last_active_at
                        ? new Date(rep.last_active_at).toLocaleDateString()
                        : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
