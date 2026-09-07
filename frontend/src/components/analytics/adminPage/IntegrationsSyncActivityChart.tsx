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
        title="Workspace sync activity"
        subtitle={`${periodCaption} · ${totalRuns.toLocaleString()} runs · ${eventsIngested.toLocaleString()} events · failure rate overlay`}
      />
      {!hasRuns ? (
        <EmptyPanel
          title="No workspace syncs in this window"
          hint="Connect Slack, Google Drive, or Gmail — sync runs and failure rate will chart here."
          minHeight={0}
        />
      ) : activeDays.length < CHART_SPARSE_MIN_POINTS ? (
        <div className="mt-4">
          <SparseChartSummary
            title="Not enough sync days for a trend chart yet"
            hint={`Only ${activeDays.length} day${activeDays.length === 1 ? '' : 's'} with runs — the full chart unlocks at ${CHART_SPARSE_MIN_POINTS}+.`}
            rows={[
              { label: 'Sync runs', value: totalRuns.toLocaleString() },
              { label: 'Failures', value: totalFailures.toLocaleString() },
              { label: 'Events ingested', value: eventsIngested.toLocaleString() },
              ...(peakFailureRate > 0
                ? [{ label: 'Peak failure rate', value: `${peakFailureRate}%` }]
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
                    <span className="text-[12px] text-[color:var(--t2)]">{value}</span>
                  )}
                />
                <Area
                  yAxisId="runs"
                  type="monotone"
                  dataKey="runs"
                  name="Sync runs"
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
                  name="Events ingested"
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
                  name="Failures"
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
                  name="Failure rate %"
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
          <p className="mt-2 text-[11px] text-[color:var(--t2)]">
            Workspace tools (Slack, Drive, Gmail), not CRM deal sync
          </p>
        </>
      )}
    </AnalyticsCard>
  );
}
