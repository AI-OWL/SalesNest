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
  const hasRuns = series.some((d) => d.runs > 0);

  return (
    <AnalyticsCard className="flex h-full min-w-0 flex-col">
      <CardHeading
        title="Workspace sync activity"
        subtitle={`${periodCaption} · ${totalRuns.toLocaleString()} runs · ${eventsIngested.toLocaleString()} items ingested`}
      />
      {!hasRuns ? (
        <EmptyPanel
          title="No workspace syncs in this window"
          hint="Connect Slack, Google Drive, or Gmail to pull knowledge into the org."
          minHeight={0}
        />
      ) : (
        <>
          <div className="mt-4 h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <defs>
                  <linearGradient id="integrationRunsFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="label" {...CHART_AXIS} tickMargin={8} />
                <YAxis yAxisId="runs" allowDecimals={false} {...CHART_AXIS} width={32} />
                <YAxis
                  yAxisId="failures"
                  orientation="right"
                  allowDecimals={false}
                  {...CHART_AXIS}
                  width={28}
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
                  strokeWidth={2}
                  fill="url(#integrationRunsFill)"
                  dot={{ r: 2, strokeWidth: 0, fill: 'var(--blue)' }}
                />
                <Line
                  yAxisId="failures"
                  type="monotone"
                  dataKey="failures"
                  name="Failures"
                  stroke="var(--r)"
                  strokeWidth={2}
                  dot={{ r: 2, strokeWidth: 0, fill: 'var(--r)' }}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-[color:var(--t3)]">
            Workspace tools (Slack, Drive, Gmail) — not CRM deal sync
          </p>
        </>
      )}
    </AnalyticsCard>
  );
}
