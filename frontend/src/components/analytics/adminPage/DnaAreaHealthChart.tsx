'use client';

import { useMemo } from 'react';
import { Bar, Cell, LabelList } from 'recharts';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  AdminChartCard,
  AdminHBarChart,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  DNA_GAP_THRESHOLD,
  scoreFill,
  type DnaAreaRow,
} from '@/lib/analytics/onboardingAnalyticsDerived';

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 11,
  fontWeight: 600,
} as const;

type Props = {
  areas: DnaAreaRow[];
  hasData: boolean;
};

export function DnaAreaHealthChart({ areas, hasData }: Props) {
  const chartData = useMemo(
    () =>
      [...areas]
        .sort((a, b) => a.score - b.score)
        .map((a) => ({
          name: a.label,
          full: a.label,
          score: a.score,
          health: a.health,
        })),
    [areas],
  );

  const weakest = chartData[0];

  return (
    <AdminChartCard
      title="DNA by area"
      subtitle={
        weakest && weakest.score < DNA_GAP_THRESHOLD
          ? `Weakest: ${weakest.full} at ${weakest.score}%. Fill gaps to raise overall DNA.`
          : `Five Company Information dimensions · on track at ≥${DNA_GAP_THRESHOLD}%`
      }
      legend={[
        { label: `On track (≥${DNA_GAP_THRESHOLD}%)`, color: 'var(--g)' },
        { label: 'Needs work', color: 'var(--a)' },
        { label: 'Critical gap', color: 'var(--r)' },
      ]}
      height="md"
    >
      {!hasData ? (
        <EmptyPanel title="No DNA scores" hint="Complete Company Information to see area health." minHeight={0} />
      ) : (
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
      )}
    </AdminChartCard>
  );
}
