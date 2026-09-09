'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '@/lib/utils';
import type { PortfolioAnnotation, PortfolioTrends } from '@/features/owner-portfolio/api';
import {
  A_META,
  AnalyticsCard,
  CardHeading,
  CHART_AREA_ACTIVE_DOT,
  CHART_AREA_DOT,
  CHART_AREA_STROKE_WIDTH,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartAreaGradientDef,
} from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { Activity, DollarSign, Lightbulb, UserMinus } from 'lucide-react';
import { formatUsdCompact } from './storeSort';

type RangeKey = '90d' | '6m' | '12m';

function formatAxisDate(iso: string, range: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  if (range === '90d') {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  return d.toLocaleDateString(undefined, { month: 'short' });
}

function ChartBlock({
  title,
  subtitle,
  icon,
  iconShell,
  children,
}: {
  title: string;
  subtitle: string;
  icon: typeof DollarSign;
  iconShell: string;
  children: ReactNode;
}) {
  return (
    <AnalyticsCard>
      <CardHeading icon={icon} iconShell={iconShell} title={title} subtitle={subtitle} />
      <div className="mt-4 h-[220px] w-full">{children}</div>
    </AnalyticsCard>
  );
}

function clusterAnnotations(annotations: PortfolioAnnotation[]): PortfolioAnnotation[] {
  // Spec: max 1–2 markers visible; cluster nearby into a single marker
  if (annotations.length <= 2) return annotations;
  const sorted = [...annotations].sort((a, b) => a.date.localeCompare(b.date));
  const out: PortfolioAnnotation[] = [];
  let i = 0;
  while (i < sorted.length && out.length < 2) {
    const first = sorted[i]!;
    const cluster = [first];
    let j = i + 1;
    while (j < sorted.length) {
      const a = new Date(`${first.date}T12:00:00`).getTime();
      const b = new Date(`${sorted[j]!.date}T12:00:00`).getTime();
      if (Math.abs(b - a) <= 14 * 86400000) {
        cluster.push(sorted[j]!);
        j += 1;
      } else break;
    }
    if (cluster.length === 1) {
      out.push(first);
    } else {
      out.push({
        date: first.date,
        label: `${cluster.length} events`,
        kind: 'cluster',
        description: cluster.map((c) => c.label).join(' · '),
      });
    }
    i = j;
  }
  return out;
}

function AnnotationMarks({ annotations }: { annotations: PortfolioAnnotation[] }) {
  const marks = clusterAnnotations(annotations);
  return (
    <>
      {marks.map((a) => (
        <ReferenceLine
          key={`${a.date}-${a.label}`}
          x={a.date}
          stroke="var(--blue)"
          strokeDasharray="3 3"
          strokeOpacity={0.55}
          label={{
            value: a.label.length > 22 ? `${a.label.slice(0, 20)}…` : a.label,
            position: 'insideTopRight',
            fill: 'var(--t2)',
            fontSize: 10,
          }}
        />
      ))}
    </>
  );
}

export function PortfolioTrendTab({
  trends,
  range,
  compareYoy,
  onRangeChange,
  onCompareChange,
}: {
  trends: PortfolioTrends;
  range: RangeKey;
  compareYoy: boolean;
  onRangeChange: (r: RangeKey) => void;
  onCompareChange: (v: boolean) => void;
}) {
  const [showExtremes, setShowExtremes] = useState(false);

  const chartData = useMemo(() => {
    return trends.series.map((p, idx) => {
      const priorByIdx = trends.prior_year_series[idx];
      const above = p.revenue >= p.revenue_target;
      return {
        ...p,
        label: formatAxisDate(p.date, range),
        revenue_yoy: priorByIdx?.revenue ?? null,
        readiness_yoy: priorByIdx?.readiness ?? null,
        turnover_yoy: priorByIdx?.turnover_rate ?? null,
        // For variance shading: band between actual and target
        rev_hi: Math.max(p.revenue, p.revenue_target),
        rev_lo: Math.min(p.revenue, p.revenue_target),
        rev_above: above,
        readiness_top: p.readiness_max ?? p.readiness,
        readiness_bot: p.readiness_min ?? p.readiness,
      };
    });
  }, [trends, range]);

  const annotationDates = useMemo(() => {
    const dates = new Set(trends.series.map((p) => p.date));
    return trends.annotations
      .map((a) => {
        if (dates.has(a.date)) return a;
        const target = new Date(`${a.date}T12:00:00`).getTime();
        let best = trends.series[0]?.date;
        let bestDiff = Infinity;
        for (const p of trends.series) {
          const diff = Math.abs(new Date(`${p.date}T12:00:00`).getTime() - target);
          if (diff < bestDiff) {
            bestDiff = diff;
            best = p.date;
          }
        }
        return best ? { ...a, date: best } : a;
      })
      .filter((a, i, arr) => arr.findIndex((x) => x.date === a.date && x.label === a.label) === i);
  }, [trends]);

  const insights = trends.insights ?? [];
  const peerBenchmark = trends.peer_turnover_benchmark ?? 12;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-1">
          {(
            [
              ['90d', '90 days'],
              ['6m', '6 months'],
              ['12m', '12 months'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onRangeChange(key)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors',
                range === key
                  ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[color:var(--t2)]">
            <input
              type="checkbox"
              checked={compareYoy}
              onChange={(e) => onCompareChange(e.target.checked)}
              className="size-3.5 rounded border-[color:var(--line2)] accent-[color:var(--blue)]"
            />
            vs. same period last year
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[color:var(--t2)]">
            <input
              type="checkbox"
              checked={showExtremes}
              onChange={(e) => setShowExtremes(e.target.checked)}
              className="size-3.5 rounded border-[color:var(--line2)] accent-[color:var(--blue)]"
            />
            Top vs bottom store band
          </label>
        </div>
      </div>

      <div className="space-y-4">
        <ChartBlock
          title="Revenue vs target"
          subtitle="Solid = actual · dashed = target · shade = variance"
          icon={DollarSign}
          iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="poVarGreen" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--g)" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="var(--g)" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="poVarRed" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--r)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--r)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid {...CHART_GRID} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(v) => formatAxisDate(String(v), range)}
                {...CHART_AXIS}
                tickMargin={8}
                minTickGap={28}
              />
              <YAxis
                {...CHART_AXIS}
                width={44}
                tickFormatter={(v) => formatUsdCompact(Number(v)).replace('$', '')}
              />
              <Tooltip
                cursor={CHART_CURSOR}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0]?.payload as {
                    revenue?: number;
                    revenue_target?: number;
                  };
                  const actual = Number(row?.revenue ?? 0);
                  const target = Number(row?.revenue_target ?? 0);
                  const variance = target ? ((actual - target) / target) * 100 : 0;
                  return (
                    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
                      <p className="mb-1 text-[11px] font-medium text-[color:var(--t2)]">
                        {formatAxisDate(String(label ?? ''), range)}
                      </p>
                      <p className="text-[12px] text-[color:var(--t2)]">
                        Actual{' '}
                        <span className="font-semibold text-[color:var(--t1)]">
                          {formatUsdCompact(actual)}
                        </span>
                      </p>
                      <p className="text-[12px] text-[color:var(--t2)]">
                        Target{' '}
                        <span className="font-semibold text-[color:var(--t1)]">
                          {formatUsdCompact(target)}
                        </span>
                      </p>
                      <p className="text-[12px] text-[color:var(--t2)]">
                        Variance{' '}
                        <span
                          className={cn(
                            'font-semibold tabular-nums',
                            variance >= 0 ? 'text-[color:var(--g)]' : 'text-[color:var(--r)]',
                          )}
                        >
                          {variance >= 0 ? '+' : ''}
                          {variance.toFixed(1)}%
                        </span>
                      </p>
                    </div>
                  );
                }}
              />
              <AnnotationMarks annotations={annotationDates} />
              <Area
                type="monotone"
                dataKey="rev_hi"
                stroke="transparent"
                fill="url(#poVarGreen)"
                fillOpacity={1}
                stackId={undefined}
                activeDot={false}
                dot={false}
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="rev_lo"
                stroke="transparent"
                fill="var(--bg)"
                fillOpacity={1}
                activeDot={false}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="revenue_target"
                name="Target"
                stroke="var(--t3)"
                strokeWidth={1.5}
                strokeDasharray="5 4"
                dot={false}
                activeDot={false}
              />
              <Line
                type="monotone"
                dataKey="revenue"
                name="Revenue"
                stroke="var(--blue)"
                strokeWidth={CHART_AREA_STROKE_WIDTH}
                dot={CHART_AREA_DOT}
                activeDot={CHART_AREA_ACTIVE_DOT}
              />
              {compareYoy ? (
                <Line
                  type="monotone"
                  dataKey="revenue_yoy"
                  name="Last year"
                  stroke="var(--t3)"
                  strokeWidth={1.5}
                  strokeDasharray="2 4"
                  dot={false}
                  connectNulls
                />
              ) : null}
            </ComposedChart>
          </ResponsiveContainer>
        </ChartBlock>

        <ChartBlock
          title="Average readiness score"
          subtitle="Portfolio mean with min–max store spread band"
          icon={Activity}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <ChartAreaGradientDef id="poReadyFill" color="var(--g)" topOpacity={0.18} />
                <linearGradient id="poReadyBand" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--g)" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="var(--g)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid {...CHART_GRID} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(v) => formatAxisDate(String(v), range)}
                {...CHART_AXIS}
                tickMargin={8}
                minTickGap={28}
              />
              <YAxis {...CHART_AXIS} width={36} domain={[0, 100]} />
              <Tooltip
                cursor={CHART_CURSOR}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0]?.payload as {
                    readiness?: number;
                    readiness_top?: number;
                    readiness_bot?: number;
                  };
                  return (
                    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
                      <p className="mb-1 text-[11px] font-medium text-[color:var(--t2)]">
                        {formatAxisDate(String(label ?? ''), range)}
                      </p>
                      <p className="text-[12px] text-[color:var(--t2)]">
                        Avg{' '}
                        <span className="font-semibold text-[color:var(--t1)]">
                          {Number(row?.readiness ?? 0).toFixed(1)}
                        </span>
                      </p>
                      <p className="text-[12px] text-[color:var(--t2)]">
                        Range{' '}
                        <span className="font-semibold text-[color:var(--t1)]">
                          {Number(row?.readiness_bot ?? 0).toFixed(0)}–
                          {Number(row?.readiness_top ?? 0).toFixed(0)}
                        </span>
                      </p>
                    </div>
                  );
                }}
              />
              <AnnotationMarks annotations={annotationDates} />
              <Area
                type="monotone"
                dataKey="readiness_top"
                stroke="transparent"
                fill="url(#poReadyBand)"
                activeDot={false}
                dot={false}
              />
              <Area
                type="monotone"
                dataKey="readiness_bot"
                stroke="transparent"
                fill="var(--bg)"
                activeDot={false}
                dot={false}
              />
              <Area
                type="monotone"
                dataKey="readiness"
                name="Readiness"
                stroke="var(--g)"
                fill="url(#poReadyFill)"
                strokeWidth={CHART_AREA_STROKE_WIDTH}
                dot={CHART_AREA_DOT}
                activeDot={CHART_AREA_ACTIVE_DOT}
              />
              {showExtremes ? (
                <>
                  <Line
                    type="monotone"
                    dataKey="readiness_top"
                    name="Top store"
                    stroke="var(--g)"
                    strokeWidth={1}
                    strokeOpacity={0.55}
                    dot={false}
                    activeDot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="readiness_bot"
                    name="Bottom store"
                    stroke="var(--r)"
                    strokeWidth={1}
                    strokeOpacity={0.55}
                    dot={false}
                    activeDot={false}
                  />
                </>
              ) : null}
              {compareYoy ? (
                <Line
                  type="monotone"
                  dataKey="readiness_yoy"
                  name="Last year"
                  stroke="var(--t3)"
                  strokeWidth={1.5}
                  strokeDasharray="2 4"
                  dot={false}
                  connectNulls
                />
              ) : null}
            </ComposedChart>
          </ResponsiveContainer>
        </ChartBlock>

        <ChartBlock
          title="Turnover rate (rolling 30-day)"
          subtitle={`Bars = portfolio · line = peer median (${peerBenchmark}%)`}
          icon={UserMinus}
          iconShell={WORKSPACE_KPI_ICON_SHELL.amber}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...CHART_GRID} vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(v) => formatAxisDate(String(v), range)}
                {...CHART_AXIS}
                tickMargin={8}
                minTickGap={28}
              />
              <YAxis {...CHART_AXIS} width={36} tickFormatter={(v) => `${v}%`} />
              <Tooltip
                cursor={CHART_CURSOR}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  return (
                    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
                      <p className="mb-1 text-[11px] font-medium text-[color:var(--t2)]">
                        {formatAxisDate(String(label ?? ''), range)}
                      </p>
                      <p className="text-[12px] text-[color:var(--t2)]">
                        Turnover{' '}
                        <span className="font-semibold text-[color:var(--t1)]">
                          {Number(payload[0]?.value ?? 0).toFixed(1)}%
                        </span>
                      </p>
                      <p className="text-[12px] text-[color:var(--t3)]">
                        Peer median {peerBenchmark}%
                      </p>
                    </div>
                  );
                }}
              />
              <AnnotationMarks annotations={annotationDates} />
              <ReferenceLine
                y={peerBenchmark}
                stroke="var(--t3)"
                strokeDasharray="4 4"
                strokeOpacity={0.8}
              />
              <Bar
                dataKey="turnover_rate"
                name="Turnover"
                fill="var(--a)"
                fillOpacity={0.75}
                radius={[3, 3, 0, 0]}
                maxBarSize={18}
              />
              {compareYoy ? (
                <Bar
                  dataKey="turnover_yoy"
                  name="Last year"
                  fill="var(--t3)"
                  fillOpacity={0.35}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={18}
                />
              ) : null}
            </BarChart>
          </ResponsiveContainer>
        </ChartBlock>
      </div>

      {insights.length > 0 ? (
        <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3">
          <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
            <Lightbulb className="size-3.5 text-[color:var(--a)]" aria-hidden />
            What this means
          </p>
          <ul className="space-y-2">
            {insights.map((insight) => (
              <li key={insight.text} className="text-[13px] leading-snug text-[color:var(--t2)]">
                {insight.text}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className={A_META}>Insights appear once enough trend history is available.</p>
      )}
    </div>
  );
}
