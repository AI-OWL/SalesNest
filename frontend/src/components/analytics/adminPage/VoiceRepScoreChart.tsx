'use client';

import { useMemo } from 'react';
import { Bar, Cell, LabelList } from 'recharts';
import { EmptyPanel } from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  AdminChartCard,
  AdminHBarChart,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { buildLowestRepChart, scoreFill, type VoiceRepRow } from '@/lib/analytics/voiceAnalyticsDerived';

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 11,
  fontWeight: 600,
} as const;

type Props = {
  reps: VoiceRepRow[];
};

export function VoiceRepScoreChart({ reps }: Props) {
  const chartData = useMemo(() => buildLowestRepChart(reps, 8), [reps]);

  if (chartData.length === 0) {
    return (
      <AdminChartCard title="Lowest scoring reps" subtitle="Average training-hub score, weakest first.">
        <EmptyPanel title="No scored reps" hint="Scores appear after practice is graded." minHeight={0} />
      </AdminChartCard>
    );
  }

  return (
    <AdminChartCard
      title="Lowest scoring reps"
      subtitle="Prioritize coaching on the left — avg session score in this period."
      height="md"
    >
      <AdminHBarChart data={chartData} yWidth={120} xDomain={[0, 100]} tooltipValueLabel="Avg score">
        <Bar dataKey="score" maxBarSize={14} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
          {chartData.map((r) => (
            <Cell key={r.userId} fill={scoreFill(r.score)} />
          ))}
          <LabelList dataKey="score" position="right" offset={8} style={VALUE_LABEL} />
        </Bar>
      </AdminHBarChart>
    </AdminChartCard>
  );
}
