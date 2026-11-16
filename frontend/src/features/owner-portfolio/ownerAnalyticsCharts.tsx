'use client';

import { useMemo, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard, AnalyticsChartTooltip } from '@/components/analytics/ui/ChartCard';
import { ADMIN_CHART_TICK } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { cn } from '@/lib/utils';
import { readinessTone, type StoreLeaderboardRow } from '@/features/owner-portfolio/benchmarking/model';
import type { DistributionBucket } from '@/features/owner-portfolio/people-readiness/model';

function scoreBarColor(score: number) {
  const tone = readinessTone(score);
  if (tone === 'green') return 'var(--g)';
  if (tone === 'amber') return 'var(--a)';
  if (tone === 'red') return 'var(--r)';
  return 'var(--blue)';
}

const BAND_COLORS = {
  ready: 'var(--g)',
  watch: 'var(--a)',
  risk: 'var(--r)',
} as const;

/** Horizontal readiness scores by rooftop — admin practice-tab bar style. */
export function OwnerRooftopReadinessChart({
  rows,
  className,
  limit = 12,
}: {
  rows: StoreLeaderboardRow[];
  className?: string;
  limit?: number;
}) {
  const data = useMemo(() => {
    return [...rows]
      .filter((r) => r.readinessAvg != null)
      .sort((a, b) => (a.readinessAvg ?? 0) - (b.readinessAvg ?? 0))
      .slice(0, limit)
      .map((r) => ({
        name: r.store.length > 20 ? `${r.store.slice(0, 18)}…` : r.store,
        score: r.readinessAvg as number,
        fullName: r.store,
      }));
  }, [rows, limit]);

  return (
    <ChartCard
      className={className}
      title="Readiness by rooftop"
      info="LMS readiness score (0–100) per store, lowest first."
      empty={data.length === 0}
      emptyTitle="No readiness scores yet"
      emptyHint="Scores appear after reps complete practice on the floor."
    >
      <div className="h-[min(320px,42vh)] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 4 }}>
            <CartesianGrid stroke="var(--line2)" horizontal={false} strokeDasharray="3 3" />
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fill: ADMIN_CHART_TICK, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={108}
              tick={{ fill: ADMIN_CHART_TICK, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'color-mix(in oklab, var(--blue) 6%, transparent)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]?.payload as { fullName: string; score: number };
                return (
                  <AnalyticsChartTooltip
                    active
                    label={row.fullName}
                    payload={[{ name: 'Readiness', value: row.score }]}
                  />
                );
              }}
            />
            <Bar dataKey="score" radius={[0, 6, 6, 0]} maxBarSize={22}>
              {data.map((entry) => (
                <Cell key={entry.fullName} fill={scoreBarColor(entry.score)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** Store counts in ready / watch / at-risk bands. */
export function OwnerRooftopBandChart({
  rows,
  className,
}: {
  rows: StoreLeaderboardRow[];
  className?: string;
}) {
  const data = useMemo(() => {
    let ready = 0;
    let watch = 0;
    let risk = 0;
    for (const r of rows) {
      const t = readinessTone(r.readinessAvg);
      if (t === 'green') ready += 1;
      else if (t === 'amber') watch += 1;
      else if (t === 'red') risk += 1;
    }
    return [
      { name: 'Ready (70+)', value: ready, color: BAND_COLORS.ready },
      { name: 'Watch (40–69)', value: watch, color: BAND_COLORS.watch },
      { name: 'At risk (<40)', value: risk, color: BAND_COLORS.risk },
    ].filter((d) => d.value > 0);
  }, [rows]);

  return (
    <ChartCard
      className={className}
      title="Portfolio bands"
      info="How many rooftops fall in each readiness band."
      empty={data.length === 0}
      emptyTitle="No rooftops yet"
    >
      <div className="h-[min(280px,38vh)] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--line2)" vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="name"
              tick={{ fill: ADMIN_CHART_TICK, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: ADMIN_CHART_TICK, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<AnalyticsChartTooltip />} />
            <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={48}>
              {data.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

/** Green / watch / at-risk rep counts for one bucket or portfolio. */
export function OwnerRepMixChart({
  bucket,
  title,
  className,
}: {
  bucket: Pick<DistributionBucket, 'green' | 'yellow' | 'red' | 'total'>;
  title: string;
  className?: string;
}) {
  const data = useMemo(
    () =>
      [
        { name: 'Ready', value: bucket.green, color: BAND_COLORS.ready },
        { name: 'Watch', value: bucket.yellow, color: BAND_COLORS.watch },
        { name: 'At risk', value: bucket.red, color: BAND_COLORS.risk },
      ].filter((d) => d.value > 0),
    [bucket.green, bucket.red, bucket.yellow],
  );

  const empty = bucket.total === 0 || data.length === 0;

  return (
    <ChartCard
      className={className}
      title={title}
      empty={empty}
      emptyTitle="No rep mix yet"
      emptyHint="Enrollments will populate this chart."
    >
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <div className="relative h-[200px] w-[200px] shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={58}
                outerRadius={82}
                paddingAngle={2}
                strokeWidth={0}
              >
                {data.map((d) => (
                  <Cell key={d.name} fill={d.color} />
                ))}
              </Pie>
              <Tooltip content={<AnalyticsChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-sn-xl font-bold tabular-nums text-[color:var(--t1)]">{bucket.total}</p>
            <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">reps</p>
          </div>
        </div>
        <ul className="w-full min-w-0 flex-1 space-y-2">
          {data.map((d) => (
            <li key={d.name} className="flex items-center justify-between gap-3 text-sn-sm">
              <span className="inline-flex items-center gap-2 font-medium text-[color:var(--t1)]">
                <span className="size-2.5 rounded-full" style={{ background: d.color }} aria-hidden />
                {d.name}
              </span>
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">{d.value}</span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}

/** Floor-ready % by store across the portfolio. */
export function OwnerStoreGreenPctChart({
  buckets,
  className,
  limit = 10,
}: {
  buckets: DistributionBucket[];
  className?: string;
  limit?: number;
}) {
  const data = useMemo(() => {
    return [...buckets]
      .filter((b) => b.total > 0)
      .sort((a, b) => a.greenPct - b.greenPct)
      .slice(0, limit)
      .map((b) => ({
        name: b.label.length > 18 ? `${b.label.slice(0, 16)}…` : b.label,
        pct: Math.round(b.greenPct),
        fullName: b.label,
      }));
  }, [buckets, limit]);

  return (
    <ChartCard
      className={className}
      title="Floor-ready % by store"
      info="Share of reps in the green readiness band."
      empty={data.length === 0}
      emptyTitle="No store mix yet"
    >
      <div className="h-[min(300px,40vh)] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 8, left: 4, bottom: 4 }}>
            <CartesianGrid stroke="var(--line2)" horizontal={false} strokeDasharray="3 3" />
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fill: ADMIN_CHART_TICK, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={100}
              tick={{ fill: ADMIN_CHART_TICK, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0]?.payload as { fullName: string; pct: number };
                return (
                  <AnalyticsChartTooltip
                    active
                    label={row.fullName}
                    payload={[{ name: 'Floor ready', value: `${row.pct}%` }]}
                  />
                );
              }}
            />
            <Bar dataKey="pct" fill="var(--blue)" radius={[0, 6, 6, 0]} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function OwnerAnalyticsChartRow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid grid-cols-1 gap-4 lg:grid-cols-2', className)}>{children}</div>
  );
}