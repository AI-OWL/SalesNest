'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AnalyticsCard,
  CardHeading,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import type { VoiceVolumePoint } from '@/lib/analytics/voiceAnalyticsDerived';

type Props = {
  series: VoiceVolumePoint[];
  scopeLabel?: string;
};

export function VoicePracticeTrendChart({ series, scopeLabel }: Props) {
  const hasVolume = series.some((d) => d.sessions > 0);
  const hasScores = series.some((d) => d.avgScore != null);

  if (series.length === 0) {
    return (
      <AnalyticsCard>
        <CardHeading title="Practice activity" subtitle="Daily sessions and average score" />
        <EmptyPanel title="No data in range" hint="Sessions appear when reps use the training hub." minHeight={0} />
      </AnalyticsCard>
    );
  }

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Practice activity"
        subtitle={
          scopeLabel && scopeLabel !== 'All reps'
            ? `${scopeLabel} · daily sessions with average score overlay.`
            : 'Sessions per day with average score overlay when available.'
        }
      />
      {!hasVolume ? (
        <EmptyPanel
          title="No practice in this window"
          hint="Sessions show here when reps start training hub practice."
          minHeight={0}
        />
      ) : (
        <>
          <div className="mt-4 h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="voiceSessionsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="label" {...CHART_AXIS} tickMargin={8} />
                <YAxis yAxisId="sessions" allowDecimals={false} {...CHART_AXIS} width={32} />
                {hasScores ? (
                  <YAxis
                    yAxisId="score"
                    orientation="right"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}`}
                    {...CHART_AXIS}
                    width={28}
                  />
                ) : null}
                <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                <Legend
                  verticalAlign="top"
                  height={28}
                  iconType="circle"
                  iconSize={8}
                  formatter={(value) => (
                    <span className="text-[12px] text-[color:var(--t2)]">{value}</span>
                  )}
                />
                <Area
                  yAxisId="sessions"
                  type="monotone"
                  dataKey="sessions"
                  name="Sessions"
                  stroke="var(--blue)"
                  strokeWidth={2}
                  fill="url(#voiceSessionsFill)"
                  dot={{ r: 2, strokeWidth: 0, fill: 'var(--blue)' }}
                />
                {hasScores ? (
                  <Line
                    yAxisId="score"
                    type="monotone"
                    dataKey="avgScore"
                    name="Avg score"
                    stroke="var(--g)"
                    strokeWidth={2}
                    dot={{ r: 2, strokeWidth: 0, fill: 'var(--g)' }}
                    connectNulls
                  />
                ) : null}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-[color:var(--t3)]">
            Left axis = sessions · right axis = avg score (0 to 100)
          </p>
        </>
      )}
    </AnalyticsCard>
  );
}
