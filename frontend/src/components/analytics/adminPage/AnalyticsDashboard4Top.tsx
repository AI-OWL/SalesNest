'use client';

import { useMemo } from 'react';

import Dashboard from '@/components/ui/dashboard-4';
import type { CategoryMixDatum } from '@/components/ui/dashboard-4-utils/category-rank-chart';
import type { CoachingRiskPoint } from '@/components/ui/dashboard-4-utils/refund-return-rate-chart';
import type { TrendRow } from '@/components/ui/dashboard-4-utils/revenue-chart';
import type { DashboardStat } from '@/components/ui/dashboard-4-utils/stats';
import type { AnalyticsOverviewPayload, HatchRepProgressRow } from '@/features/hatch-admin/api';
import {
  analyticsRangeMetricsCaption,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';

function fmtDelta(delta: number | null | undefined): number | null {
  if (delta == null || !Number.isFinite(delta)) return null;
  return Math.round(delta * 10) / 10;
}

function scoreMixFromDistribution(
  rows: { label: string; count: number }[],
): CategoryMixDatum[] {
  const total = rows.reduce((sum, r) => sum + Math.max(0, r.count), 0);
  if (total <= 0) return [];
  return rows
    .filter((r) => r.count > 0)
    .map((r) => ({
      category: r.label,
      share: Math.round((r.count / total) * 1000) / 10,
    }));
}

function scoreMixFromReps(reps: readonly HatchRepProgressRow[]): CategoryMixDatum[] {
  if (!reps.length) return [];
  const bands = [
    { category: '0–24%', min: 0, max: 24 },
    { category: '25–49%', min: 25, max: 49 },
    { category: '50–74%', min: 50, max: 74 },
    { category: '75–99%', min: 75, max: 99 },
    { category: '100%', min: 100, max: 100 },
  ];
  const counts = bands.map((b) => ({
    category: b.category,
    count: reps.filter((r) => {
      const p = Math.round(Number(r.progress_percent) || 0);
      return p >= b.min && p <= b.max;
    }).length,
  }));
  return scoreMixFromDistribution(counts.map((c) => ({ label: c.category, count: c.count })));
}

/**
 * Build a weekday coaching-risk series from completion trend:
 * risk ≈ share still incomplete (100 − readiness).
 * Headline uses live flagged / enrolled ratio when available.
 */
function coachingRiskFromCompletion(
  completion: { date: string; completion_pct: number }[],
): CoachingRiskPoint[] {
  const last7 = completion.slice(-7);
  return last7.map((row) => {
    const d = new Date(`${row.date}T12:00:00`);
    const day = Number.isNaN(d.getTime())
      ? row.date.slice(5)
      : d.toLocaleDateString(undefined, { weekday: 'short' });
    const readiness = Math.min(100, Math.max(0, Number(row.completion_pct) || 0));
    return {
      day,
      riskRate: Math.round((100 - readiness) * 10) / 10,
    };
  });
}

export type AnalyticsDashboard4TopProps = {
  dateRange: AnalyticsDateRange;
  overview: AnalyticsOverviewPayload | null | undefined;
  reps: readonly HatchRepProgressRow[];
  flaggedIds: ReadonlySet<string>;
  completion: { date: string; completion_pct: number }[];
  scoreDistribution: { label: string; count: number }[];
  loading?: boolean;
};

export function AnalyticsDashboard4Top({
  dateRange,
  overview,
  reps,
  flaggedIds,
  completion,
  scoreDistribution,
  loading = false,
}: AnalyticsDashboard4TopProps) {
  const periodLabel = analyticsRangeMetricsCaption(dateRange);
  const kpis = overview?.workspace_kpis;

  const stats: DashboardStat[] = useMemo(() => {
    const enrolled = kpis?.enrolled ?? overview?.total_enrolled ?? reps.length;
    const sessions = kpis?.sessions ?? 0;
    const avgCompletion = kpis?.avg_completion ?? Math.round(
      reps.length
        ? reps.reduce((s, r) => s + (Number(r.progress_percent) || 0), 0) / reps.length
        : 0,
    );
    const graduated = kpis?.graduated ?? overview?.total_graduated ?? 0;
    const hint = `vs prior ${periodLabel.toLowerCase()}`;

    return [
      {
        label: 'Enrolled reps',
        value: enrolled.toLocaleString(),
        delta: fmtDelta(kpis?.enrolled_delta),
        hint,
      },
      {
        label: 'Practice sessions',
        value: sessions.toLocaleString(),
        delta: fmtDelta(kpis?.sessions_delta),
        hint,
      },
      {
        label: 'Avg completion',
        value: `${Math.round(avgCompletion)}%`,
        delta: fmtDelta(kpis?.avg_completion_delta),
        hint,
      },
      {
        label: 'Graduated',
        value: graduated.toLocaleString(),
        delta: fmtDelta(kpis?.graduated_delta),
        hint,
      },
    ];
  }, [kpis, overview, reps, periodLabel]);

  const readinessTrend: TrendRow[] = useMemo(
    () =>
      completion.map((row) => ({
        date: row.date,
        value: Math.min(100, Math.max(0, Math.round(Number(row.completion_pct) || 0))),
      })),
    [completion],
  );

  const coachingRiskSeries = useMemo(
    () => coachingRiskFromCompletion(completion),
    [completion],
  );

  const coachingRiskHeadlinePct = useMemo(() => {
    const enrolled = Math.max(1, kpis?.enrolled ?? overview?.total_enrolled ?? reps.length ?? 1);
    const flagged = flaggedIds.size;
    if (flagged > 0) return Math.round((flagged / enrolled) * 1000) / 10;
    const last = coachingRiskSeries.at(-1)?.riskRate;
    return last ?? 0;
  }, [flaggedIds, kpis, overview, reps.length, coachingRiskSeries]);

  const scoreMix = useMemo(() => {
    const fromDist = scoreMixFromDistribution(scoreDistribution);
    return fromDist.length ? fromDist : scoreMixFromReps(reps);
  }, [scoreDistribution, reps]);

  if (loading) {
    return (
      <div
        className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4"
        aria-busy="true"
        aria-label="Loading analytics overview"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-muted/60" />
        ))}
        <div className="h-72 animate-pulse rounded-xl bg-muted/60 md:col-span-2 lg:col-span-4" />
        <div className="h-72 animate-pulse rounded-xl bg-muted/60 md:col-span-2" />
        <div className="h-72 animate-pulse rounded-xl bg-muted/60 md:col-span-2" />
      </div>
    );
  }

  return (
    <section aria-label="Analytics overview dashboard">
      <Dashboard
        stats={stats}
        readinessTrend={readinessTrend}
        coachingRiskSeries={coachingRiskSeries}
        coachingRiskHeadlinePct={coachingRiskHeadlinePct}
        scoreMix={scoreMix}
        periodLabel={periodLabel}
      />
    </section>
  );
}
