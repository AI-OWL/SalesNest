'use client';

import { useMemo } from 'react';
import { Bar, Cell, LabelList } from 'recharts';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  AdminChartCard,
  AdminHBarChart,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { scoreFill, type DnaGapRow } from '@/lib/analytics/onboardingAnalyticsDerived';

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 11,
  fontWeight: 600,
} as const;

export function DnaGapPriorityChart({ gaps }: { gaps: DnaGapRow[] }) {
  const chartData = useMemo(
    () =>
      gaps.map((g) => ({
        name: g.label,
        full: g.label,
        score: g.score,
        gain: g.potential_gain,
      })),
    [gaps],
  );

  if (gaps.length === 0) {
    return (
      <AdminChartCard title="Gap priority" subtitle="Areas below threshold — sorted by score.">
        <EmptyPanel title="No gaps" hint="All DNA areas meet the completeness threshold." minHeight={0} />
      </AdminChartCard>
    );
  }

  return (
    <AdminChartCard
      title="Gap priority"
      subtitle="Lowest scores first — higher potential gain means more impact when filled."
      height="md"
    >
      <AdminHBarChart
        data={chartData}
        yWidth={108}
        xDomain={[0, 100]}
        tooltipValueLabel="Score"
        tooltipSuffix="%"
        tooltipTitleKey="full"
      >
        <Bar dataKey="score" maxBarSize={14} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
          {chartData.map((d) => (
            <Cell key={d.full} fill={scoreFill(d.score)} />
          ))}
          <LabelList
            dataKey="score"
            position="right"
            offset={8}
            style={VALUE_LABEL}
            formatter={(v: number) => `${v}%`}
          />
        </Bar>
      </AdminHBarChart>
    </AdminChartCard>
  );
}
