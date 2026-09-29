'use client';

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AnalyticsCard,
  CardHeading,
  CHART_AREA_ACTIVE_DOT,
  CHART_AREA_DOT,
  CHART_AREA_STROKE_WIDTH,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  CHART_SPARSE_MIN_POINTS,
  ChartAreaGradientDef,
  ChartTooltip,
  EmptyPanel,
  SparseChartSummary,
} from '@/components/analytics/analyticsUi';
import type { SyncActivityPoint } from '@/lib/analytics/crmAnalyticsDerived';

export function IntegrationsSyncActivityChart({
  series,
  periodCaption,
  totalRuns,
  eventsIngested,
}: {
  series: SyncActivityPoint[];
  periodCaption: string;
  totalRuns: number;
  eventsIngested: number;
}) {
  const activeDays = useMemo(() => series.filter((d) => d.runs > 0), [series]);
  const hasRuns = activeDays.length > 0;
  const totalFailures = useMemo(
    () => series.reduce((sum, d) => sum + (d.failures ?? 0), 0),
    [series],
  );
  const peakFailureRate = useMemo(() => {
    const rates = series.map((d) => d.failureRatePct ?? 0);
    return rates.length ? Math.max(...rates) : 0;
  }, [series]);

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Connected tools"
        subtitle={`${periodCaption} · ${totalRuns.toLocaleString()} updates · ${eventsIngested.toLocaleString()} items brought in`}
      />
      {!hasRuns ? (
        <EmptyPanel
          title="No updates in this period"
          hint="Connect Slack, Google Drive, or Gmail. Updates will show here."
          minHeight={0}
        />
      ) : activeDays.length < CHART_SPARSE_MIN_POINTS ? (
        <div className="mt-4">
          <SparseChartSummary
            title="Not enough days for a trend yet"
            hint={`Only ${activeDays.length} day${activeDays.length === 1 ? '' : 's'} with updates. The chart appears after ${CHART_SPARSE_MIN_POINTS} days.`}
            rows={[
              { label: 'Updates', value: totalRuns.toLocaleString() },
              { label: 'Failed updates', value: totalFailures.toLocaleString() },
              { label: 'Items brought in', value: eventsIngested.toLocaleString() },
              ...(peakFailureRate > 0
                ? [{ label: 'Most failures in a day', value: `${peakFailureRate}%` }]
                : []),
            ]}
          />
        </div>
      ) : (
        <>
          <div className="mt-4 h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  <ChartAreaGradientDef id="integrationRunsFill" topOpacity={0.22} />
                  <ChartAreaGradientDef id="integrationFailuresFill" color="var(--r)" topOpacity={0.2} />
                  <ChartAreaGradientDef id="integrationEventsFill" color="var(--g)" topOpacity={0.14} />
                  <ChartAreaGradientDef id="integrationRateFill" color="var(--a)" topOpacity={0.16} />
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="label" {...CHART_AXIS} tickMargin={8} />
                <YAxis yAxisId="runs" allowDecimals={false} {...CHART_AXIS} width={32} />
                <YAxis
                  yAxisId="rate"
                  orientation="right"
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  {...CHART_AXIS}
                  width={36}
                />
                <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                <Legend
                  verticalAlign="top"
                  height={28}
                  iconType="circle"
                  iconSize={8}
                  formatter={(value) => (
                    <span className="text-sn-xs text-[color:var(--t2)]">{value}</span>
                  )}
                />
                <Area
                  yAxisId="runs"
                  type="monotone"
                  dataKey="runs"
                  name="Updates"
                  stroke="var(--blue)"
                  strokeWidth={CHART_AREA_STROKE_WIDTH}
                  fill="url(#integrationRunsFill)"
                  dot={{ ...CHART_AREA_DOT, fill: 'var(--blue)' }}
                  activeDot={CHART_AREA_ACTIVE_DOT}
                />
                <Area
                  yAxisId="runs"
                  type="monotone"
                  dataKey="eventsIngested"
                  name="Items brought in"
                  stroke="var(--g)"
                  strokeWidth={CHART_AREA_STROKE_WIDTH}
                  fill="url(#integrationEventsFill)"
                  dot={{ ...CHART_AREA_DOT, fill: 'var(--g)' }}
                  activeDot={CHART_AREA_ACTIVE_DOT}
                  connectNulls
                />
                <Area
                  yAxisId="runs"
                  type="monotone"
                  dataKey="failures"
                  name="Failed updates"
                  stroke="var(--r)"
                  strokeWidth={CHART_AREA_STROKE_WIDTH}
                  fill="url(#integrationFailuresFill)"
                  dot={{ ...CHART_AREA_DOT, fill: 'var(--r)' }}
                  activeDot={CHART_AREA_ACTIVE_DOT}
                  connectNulls
                />
                <Area
                  yAxisId="rate"
                  type="monotone"
                  dataKey="failureRatePct"
                  name="Share of failed updates"
                  stroke="var(--a)"
                  strokeWidth={CHART_AREA_STROKE_WIDTH}
                  fill="url(#integrationRateFill)"
                  strokeDasharray="4 3"
                  dot={{ ...CHART_AREA_DOT, fill: 'var(--a)' }}
                  activeDot={CHART_AREA_ACTIVE_DOT}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-sn-xs text-[color:var(--t2)]">
            Slack, Drive, and Gmail. CRM deal updates are separate.
          </p>
        </>
      )}
    </AnalyticsCard>
  );
}
