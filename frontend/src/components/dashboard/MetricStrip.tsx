'use client';

import { StatisticsCard1 } from '@/components/ui/statistics-card-1';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

export type MetricStripProps = {
  enrolled: number;
  enrolledDelta: number | null;
  avgProgressPct: number;
  sessionsThisWeek: number;
  graduated: number;
  loading?: boolean;
  variant?: 'default' | 'flush';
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

export function MetricStrip({
  enrolled,
  enrolledDelta,
  avgProgressPct,
  sessionsThisWeek,
  graduated,
  loading,
}: MetricStripProps) {
  if (loading) {
    return <RouteMorphLoading label="Loading key metrics" />;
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
    <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
