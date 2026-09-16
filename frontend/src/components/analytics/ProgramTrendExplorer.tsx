'use client';

import { useId, useMemo } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge-2';
import { ChartConfig, ChartContainer } from '@/components/ui/line-charts-6';

export type ProgramMetricKey = 'completion' | 'velocity' | 'quality' | 'retention';

export type ProgramMetricSeriesConfig = Record<
  ProgramMetricKey,
  { label: string; suffix: string; points: { label: string; v: number }[] }
>;

const METRIC_COLORS: Record<ProgramMetricKey, string> = {
  completion: '#38bdf8',
  velocity: '#a78bfa',
  quality: '#4ade80',
  retention: '#22d3ee',
};

function formatMetricValue(key: ProgramMetricKey, v: number, suffix: string) {
  if (suffix === '%') return `${v}${suffix}`;
  if (key === 'velocity') return String(v);
  return suffix ? `${v}${suffix}` : String(v);
}

function formatDelta(key: ProgramMetricKey, delta: number, suffix: string) {
  const sign = delta > 0 ? '+' : '';
  if (suffix === '%') return `${sign}${delta.toFixed(1)} pts`;
  if (key === 'velocity') return `${sign}${delta.toFixed(2)}`;
  return `${sign}${delta.toFixed(1)}${suffix}`;
}

type ChartRow = { date: string; value: number; deltaPrev: number | null };

type Props = {
  surfaceClassName: string;
  memberScoped: boolean;
  series: ProgramMetricSeriesConfig;
  metricKeys: readonly ProgramMetricKey[];
  selected: ProgramMetricKey;
  onSelect: (k: ProgramMetricKey) => void;
};

export function ProgramTrendExplorer({
  surfaceClassName,
  memberScoped,
  series,
  metricKeys,
  selected,
  onSelect,
}: Props) {
  const uid = useId().replace(/:/g, '');
  const gradId = `pt-area-${uid}`;

  const activeSeries = series[selected];
  const stroke = METRIC_COLORS[selected];

  const chartRows: ChartRow[] = useMemo(() => {
    return activeSeries.points.map((p, i, arr) => ({
      date: p.label,
      value: p.v,
      deltaPrev: i > 0 ? p.v - arr[i - 1].v : null,
    }));
  }, [activeSeries.points]);

  const yDomain = useMemo(() => {
    const vals = chartRows.map((r) => r.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = Math.max((max - min) * 0.12, selected === 'velocity' ? 0.15 : max * 0.03);
    const lo = selected === 'velocity' ? Math.max(0, min - pad) : Math.max(0, min - pad);
    const hi = max + pad;
    return [lo, hi] as [number, number];
  }, [chartRows, selected]);

  const periodAvg = useMemo(() => {
    if (!chartRows.length) return 0;
    return chartRows.reduce((s, r) => s + r.value, 0) / chartRows.length;
  }, [chartRows]);

  const insight = useMemo(() => {
    if (chartRows.length < 2) return null;
    const first = chartRows[0].value;
    const last = chartRows[chartRows.length - 1].value;
    const net = last - first;
    const word = net >= 0 ? 'Up' : 'Down';
    return `${word} ${formatMetricValue(selected, Math.abs(net), activeSeries.suffix)} from first to last check-in · mean ${formatMetricValue(selected, periodAvg, activeSeries.suffix)}`;
  }, [chartRows, selected, activeSeries.suffix, periodAvg]);

  const chartConfig = useMemo(
    () =>
      ({
        value: {
          label: activeSeries.label,
          color: stroke,
        },
      }) satisfies ChartConfig,
    [activeSeries.label, stroke],
  );

  const metricSummaries = useMemo(() => {
    return metricKeys.map((key) => {
      const pts = series[key].points;
      const last = pts[pts.length - 1]?.v ?? 0;
      const prev = pts.length > 1 ? (pts[pts.length - 2]?.v ?? pts[0]?.v ?? last) : pts[0]?.v ?? last;
      const change = prev !== 0 ? ((last - prev) / prev) * 100 : 0;
      const isPositive = change >= 0;
      return { key, label: series[key].label, last, prev, change, isPositive, suffix: series[key].suffix };
    });
  }, [metricKeys, series]);

  return (
    <div className={cn(surfaceClassName, 'overflow-hidden py-0')}>
      <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Program trend</h2>
            <p className="text-[12px] leading-snug text-[color:var(--t2)]">
              {memberScoped
                ? 'Scoped to this learner (demo). Pick a metric, then hover the chart for period detail.'
                : 'Pick a metric below, then hover the chart for period-over-period detail.'}
            </p>
            {insight ? (
              <p className="text-[12px] font-medium leading-snug text-[color:var(--t1)]">{insight}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5">
            <span className="size-2 shrink-0 rounded-full ring-2 ring-white/20" style={{ backgroundColor: stroke }} aria-hidden />
            <span className="max-w-[200px] truncate text-[11px] font-medium text-[color:var(--t2)] sm:max-w-[240px]">
              {activeSeries.label}
            </span>
          </div>
        </div>
      </div>

      <div className="border-b border-[color:var(--line2)] p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {metricSummaries.map((m) => {
            const isActive = selected === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => onSelect(m.key)}
                className={cn(
                  'flex min-h-[108px] flex-col justify-center rounded-[12px] border px-3.5 py-3 text-start transition-[background,border-color,box-shadow] duration-200 sm:min-h-[118px] sm:px-4 sm:py-3.5',
                  isActive
                    ? 'border-[color:color-mix(in_oklab,var(--blue)_42%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] shadow-[0_1px_0_rgba(255,255,255,0.06)]'
                    : 'border-[color:color-mix(in_oklab,white_6%,var(--line2))] bg-[color:var(--s2)] hover:border-[color:rgba(255,255,255,0.12)] hover:bg-white/[0.03]',
                )}
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <span className="line-clamp-2 text-left text-[11px] font-semibold leading-snug text-[color:var(--t2)] sm:text-[12px]">
                    {m.label}
                  </span>
                  <Badge variant={m.isPositive ? 'success' : 'destructive'} appearance="outline" size="sm" className="shrink-0">
                    {m.isPositive ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
                    {Math.abs(m.change).toFixed(1)}%
                  </Badge>
                </div>
                <div className="text-[clamp(1.25rem,3.5vw,1.5rem)] font-bold leading-none tracking-[-0.04em] text-[color:var(--t1)] tabular-nums">
                  {formatMetricValue(m.key, m.last, m.suffix)}
                </div>
                <div className="mt-2 text-[11px] text-[color:var(--t3)]">Prior period {formatMetricValue(m.key, m.prev, m.suffix)}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-4 pb-5 pt-2 sm:px-6 sm:pb-6 sm:pt-3">
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-[min(20rem,48vw)] w-full min-h-[260px] max-h-[380px] [&_.recharts-cartesian-axis-tick_text]:fill-[color:var(--t2)]"
        >
          <ComposedChart
            data={chartRows}
            margin={{ top: 8, right: 8, left: 4, bottom: 4 }}
            style={{ overflow: 'visible' }}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity={0.28} />
                <stop offset="55%" stopColor={stroke} stopOpacity={0.08} />
                <stop offset="100%" stopColor={stroke} stopOpacity={0} />
              </linearGradient>
            </defs>

            <CartesianGrid
              strokeDasharray="3 6"
              vertical
              horizontal
              stroke="rgba(255,255,255,0.08)"
              strokeOpacity={1}
            />

            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: 'var(--t2)', fontWeight: 500 }}
              tickMargin={12}
              dy={4}
            />

            <YAxis
              domain={yDomain}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: 'var(--t2)', fontWeight: 500 }}
              tickMargin={10}
              width={48}
              tickCount={6}
              tickFormatter={(v) => formatMetricValue(selected, Number(v), activeSeries.suffix)}
            />

            <ReferenceLine
              y={periodAvg}
              stroke="rgba(148,163,184,0.35)"
              strokeDasharray="5 5"
              strokeWidth={1}
              ifOverflow="extendDomain"
            />

            <Tooltip
              cursor={{ stroke: 'rgba(56,189,248,0.45)', strokeWidth: 1, strokeDasharray: '4 4' }}
              content={({ active: tooltipOpen, payload, label }) => {
                if (!tooltipOpen || !payload?.[0]) return null;
                const row = payload[0].payload as ChartRow;
                const v = row.value;
                const d = row.deltaPrev;
                return (
                  <div className="min-w-[10rem] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3.5 py-2.5 shadow-xl ring-1 ring-[color:var(--line)]">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Period</p>
                    <p className="mt-0.5 text-[13px] font-semibold text-[color:var(--t1)]">{label}</p>
                    <div className="mt-2 border-t border-[color:var(--line2)] pt-2">
                      <p className="text-[11px] text-[color:var(--t2)]">{activeSeries.label}</p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
                        {formatMetricValue(selected, v, activeSeries.suffix)}
                      </p>
                      {d != null ? (
                        <p
                          className={cn(
                            'mt-1 text-[11px] font-medium tabular-nums',
                            d >= 0 ? 'text-[color:var(--g)]' : 'text-[color:color-mix(in_oklab,var(--r)_85%,var(--t2))]',
                          )}
                        >
                          vs prior {formatDelta(selected, d, activeSeries.suffix)}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-[color:var(--t3)]">Series start</p>
                      )}
                    </div>
                  </div>
                );
              }}
            />

            <Area
              type="monotone"
              dataKey="value"
              stroke="transparent"
              fill={`url(#${gradId})`}
              fillOpacity={1}
              isAnimationActive={false}
              baseLine={yDomain[0]}
            />

            <Line
              type="monotone"
              dataKey="value"
              name={activeSeries.label}
              stroke={stroke}
              strokeWidth={2.5}
              dot={{
                r: 4,
                fill: stroke,
                stroke: 'rgba(255,255,255,0.92)',
                strokeWidth: 2,
              }}
              activeDot={{
                r: 7,
                fill: stroke,
                stroke: '#fff',
                strokeWidth: 2.5,
              }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ChartContainer>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-0.5 text-[10px] text-[color:var(--t3)] sm:text-[11px]">
          <span>Dashed line = average across visible periods.</span>
          <span className="tabular-nums">Range auto-scaled to data</span>
        </div>
      </div>
    </div>
  );
}
