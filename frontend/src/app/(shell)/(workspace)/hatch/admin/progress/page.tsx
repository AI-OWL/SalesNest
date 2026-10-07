'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { fetchHatchAdminProgress, type HatchRepProgressRow } from '@/features/hatch-admin/api';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { cn } from '@/lib/utils';
import { firstNameFromLabel } from '@/lib/utils/display';
import { getComparisonText, getRiskFallback, peopleFromWorkspace, READINESS_TARGET_PCT, wording } from '@/lib/wording';
import {
  HATCH_DEEP_PANEL_CLASS,
  HATCH_HUB_AMBIENT_STYLE,
  HATCH_STAT_CARD_CLASSNAME,
} from '@/components/hatch/hatchUiTokens';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

const PROGRESS_PANEL = cn('relative z-0 overflow-hidden p-0', HATCH_DEEP_PANEL_CLASS);

function ProgressStatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail?: string;
}) {
  return (
    <div className={cn('relative overflow-hidden', HATCH_STAT_CARD_CLASSNAME)}>
      <p className="text-sn-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-foreground sm:mt-4 sm:text-3xl">
        {value}
      </p>
      {detail ? <p className="mt-2 text-sn-xs leading-snug text-muted-foreground">{detail}</p> : null}
    </div>
  );
}

export default function HatchAdminProgressPage() {
  const router = useRouter();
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
      <HatchLeadLibraryPageChrome>
        <HatchFullPageSkeleton page="Progress" detail="loading rep enrollments and completion data" />
      </HatchLeadLibraryPageChrome>
    );
  }

  if (error || !data) {
    return (
      <HatchLeadLibraryPageChrome>
        <div className="mx-auto max-w-md space-y-4 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
          <p className="text-sm text-destructive">{error || 'No data'}</p>
          <Button variant="outline" className="rounded-xl" onClick={() => window.location.reload()}>
            Retry
          </Button>
        </div>
      </HatchLeadLibraryPageChrome>
    );
  }

  const totalModules =
    data.reps.length > 0 ? Math.max(...data.reps.map((r) => r.total_modules || 0), 1) : 1;
  const avgCompletion =
    data.reps.length > 0
      ? Math.round(data.reps.reduce((a, r) => a + (r.progress_percent || 0), 0) / data.reps.length)
      : 0;
  const avgScore =
    data.reps.length > 0
      ? Math.round(data.reps.reduce((a, r) => a + (r.avg_score ?? 0), 0) / data.reps.length)
      : 0;

  return (
    <HatchLeadLibraryPageChrome>
      <div className="space-y-6 sm:space-y-8">
        <HatchPageHeader
          badge="Progress"
          title="Team progress"
          description="Enrollment based progress through the published Hatch course. Voice drill gaps and heatmaps live on Team overview."
          onBack={() => router.back()}
        />

        <p className="text-sm text-muted-foreground">
          <Link href="/hatch/team-progress" className="font-medium text-primary underline-offset-4 hover:underline">
            Open team overview
          </Link>{' '}
          for completion trends, per-module heatmap, and rep report cards (including end-of-module voice practice).
        </p>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          <ProgressStatCard label="Enrolled" value={data.total_enrolled} />
          <ProgressStatCard
            label={wording.manager.screens.hatch.teamReadiness}
            value={data.reps.length === 0 ? '—' : `${avgCompletion}%`}
            detail={
              data.reps.length === 0
                ? 'Still gathering data, not yet scored'
                : getComparisonText({
                    current: avgCompletion,
                    target: READINESS_TARGET_PCT,
                    audience: 'manager',
                  }) || `target ${READINESS_TARGET_PCT}%`
            }
          />
          <ProgressStatCard label="Typical modules" value={totalModules} />
          <ProgressStatCard
            label="Avg score"
            value={data.reps.length === 0 ? '—' : avgScore}
            detail={
              data.reps.length === 0
                ? undefined
                : getRiskFallback(peopleFromWorkspace({ reps: data.reps })) ?? `${data.reps.length} reps`
            }
          />
        </div>

        <section className={PROGRESS_PANEL}>
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.22]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <div className="relative overflow-x-auto">
            <table className="sn-table-05 w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-muted/25 dark:border-white/10 dark:bg-white/[0.04]">
                  <th className="px-4 py-3 text-sn-xs font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
                    Rep
                  </th>
                  <th className="px-4 py-3 text-sn-xs font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
                    Progress
                  </th>
                  <th className="px-4 py-3 text-sn-xs font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
                    Modules
                  </th>
                  <th className="px-4 py-3 text-sn-xs font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
                    Avg score
                  </th>
                  <th className="px-4 py-3 text-sn-xs font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
                    Voice pending
                  </th>
                  <th className="px-4 py-3 text-sn-xs font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
                    Last active
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.reps.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground sm:px-5">
                      No enrollments yet. Publish a course and invite reps to see progress here.
                    </td>
                  </tr>
                ) : (
                  data.reps.map((rep) => {
                    const name =
                      firstNameFromLabel(rep.full_name) ||
                      rep.full_name?.trim() ||
                      rep.email ||
                      'User';
                    const pct = Math.round(rep.progress_percent || 0);
                    const score = rep.avg_score ?? 0;
                    const scoreColor =
                      score >= 75 ? '#22C55E' : score >= 55 ? '#F59E0B' : score > 0 ? '#EF4444' : undefined;
                    const voicePending = rep.voice_practice_pending ?? 0;
                    return (
                      <tr
                        key={rep.user_id}
                        className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/20 dark:border-white/[0.06] dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-4 py-3 sm:px-5">
                          <div className="flex items-center gap-2">
                            <div
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                              style={{ background: 'var(--sn-red)' }}
                            >
                              {(name[0] || '?').toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{name}</p>
                              {rep.email ? (
                                <p className="truncate text-sn-xs text-muted-foreground">{rep.email}</p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 sm:px-5">
                          <div className="flex max-w-[160px] items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-[var(--sn-red)] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">{pct}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground sm:px-5">
                          {rep.completed_modules ?? 0}/{rep.total_modules ?? 0}
                        </td>
                        <td className="px-4 py-3 sm:px-5">
                          <span className="font-medium tabular-nums" style={{ color: scoreColor }}>
                            {score > 0 ? score : '0'}
                          </span>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground sm:px-5">
                          {voicePending > 0 ? (
                            <span className="font-medium text-amber-600 dark:text-amber-400">{voicePending}</span>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground sm:px-5">
                          {rep.last_active_at ? new Date(rep.last_active_at).toLocaleDateString() : '0'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
