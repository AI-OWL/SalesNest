"use client";

import { CategoryRankChart, type CategoryMixDatum } from "@/components/ui/dashboard-4-utils/category-rank-chart";
import { QuickActions, type QuickActionItem } from "@/components/ui/dashboard-4-utils/quick-actions";
import {
  RefundReturnRateChart,
  type CoachingRiskPoint,
} from "@/components/ui/dashboard-4-utils/refund-return-rate-chart";
import { RevenueChart, type TrendRow } from "@/components/ui/dashboard-4-utils/revenue-chart";
import { DashboardStats, type DashboardStat } from "@/components/ui/dashboard-4-utils/stats";
import { cn } from "@/lib/utils";

export type AnalyticsDashboard4Props = {
  stats: readonly DashboardStat[];
  readinessTrend: readonly TrendRow[];
  coachingRiskSeries: readonly CoachingRiskPoint[];
  coachingRiskHeadlinePct: number;
  scoreMix: readonly CategoryMixDatum[];
  periodLabel?: string;
  actions?: readonly QuickActionItem[];
  className?: string;
};

/**
 * Commerce dashboard-4 layout, remapped for Hatch analytics:
 * KPI strip → readiness trend → coaching risk → score mix → quick actions.
 */
export function Dashboard({
  stats,
  readinessTrend,
  coachingRiskSeries,
  coachingRiskHeadlinePct,
  scoreMix,
  periodLabel = "Selected range",
  actions,
  className,
}: AnalyticsDashboard4Props) {
  return (
    <div className={cn("grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4", className)}>
      <DashboardStats stats={stats} />
      <RevenueChart
        data={readinessTrend}
        title="Team readiness over time"
        reportHref="/analytics?section=team"
        reportLabel="Open team analytics"
      />
      <RefundReturnRateChart
        series={coachingRiskSeries}
        headlinePct={coachingRiskHeadlinePct}
        description={periodLabel}
        headlineLabel="of enrolled reps flagged"
        footerHref="/analytics?section=team"
        footerLabel="Open coaching view"
      />
      <CategoryRankChart
        data={scoreMix}
        title="Score mix"
        description={`${periodLabel} · share of reps by score band`}
      />
      <QuickActions actions={actions} />
    </div>
  );
}

export default Dashboard;
