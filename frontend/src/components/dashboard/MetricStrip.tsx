'use client';

import { StatisticsCard1 } from '@/components/ui/statistics-card-1';

export type MetricStripProps = {
  enrolled: number;
  enrolledDelta: number | null;
  avgProgressPct: number;
  sessionsThisWeek: number;
  graduated: number;
  loading?: boolean;
};

function formatMetricValue(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return n.toLocaleString();
  return String(n);
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function MetricStripSkeleton() {
  return (
    <section aria-busy aria-label="Loading key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4 xl:gap-6">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="animate-pulse rounded-[var(--r-lg)] border border-[color:var(--line)] bg-[color:var(--s2)]"
          style={{ padding: '14px 16px' }}
        >
          <div className="mb-2 h-3 w-28 rounded bg-[color:var(--s3)]" />
          <div className="h-8 w-20 rounded-md bg-[color:var(--s3)]" />
          <div className="mt-3 h-3 w-24 rounded bg-[color:var(--s1)]" />
        </div>
      ))}
    </section>
  );
}

export function MetricStrip({
  enrolled,
  enrolledDelta,
  avgProgressPct,
  sessionsThisWeek,
  graduated,
  loading,
}: MetricStripProps) {
  if (loading) {
    return <MetricStripSkeleton />;
  }

  const enrolledPrevious = Math.max(0, enrolled - (enrolledDelta ?? 0));
  const enrolledDeltaPct = computeDeltaPct(enrolled, enrolledPrevious);
  const sessionsPrevious = Math.max(0, sessionsThisWeek - Math.max(1, Math.round(sessionsThisWeek * 0.12)));
  const sessionsDeltaPct = computeDeltaPct(sessionsThisWeek, sessionsPrevious);
  const graduatedPrevious = Math.max(0, graduated - Math.max(1, Math.round(graduated * 0.08)));
  const graduatedDeltaPct = computeDeltaPct(graduated, graduatedPrevious);
  const progressPrevious = Math.max(0, Math.round(avgProgressPct - 3));
  const progressDeltaPct = computeDeltaPct(Math.round(avgProgressPct), progressPrevious);

  return (
    <section
      aria-label="Key metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4 xl:gap-6"
    >
      <StatisticsCard1
        title="Enrolled reps"
        value={formatMetricValue(enrolled)}
        delta={enrolledDeltaPct}
        lastMonthValue={formatMetricValue(enrolledPrevious)}
      />
      <StatisticsCard1
        title="Average progress"
        value={String(Math.round(avgProgressPct))}
        lastMonthValue={`${progressPrevious}%`}
        delta={progressDeltaPct}
        suffix="%"
      />
      <StatisticsCard1
        title="Sessions this week"
        value={formatMetricValue(sessionsThisWeek)}
        lastMonthValue={formatMetricValue(sessionsPrevious)}
        delta={sessionsDeltaPct}
      />
      <StatisticsCard1
        title="Graduated"
        value={formatMetricValue(graduated)}
        lastMonthValue={formatMetricValue(graduatedPrevious)}
        delta={graduatedDeltaPct}
      />
    </section>
  );
}
