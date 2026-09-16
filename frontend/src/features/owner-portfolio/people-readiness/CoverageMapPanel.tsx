'use client';

import { useMemo } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Line,
} from 'recharts';
import { Map as MapIcon } from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
} from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleEmptyState, PR } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import type { BenchStrengthRow } from '@/features/owner-portfolio/people-readiness/model';

function depthColor(_depth?: number) {
  return 'var(--blue)';
}

function depthZone(depth: number): 'low' | 'mid' | 'high' {
  if (depth < 0.7) return 'low';
  if (depth < 1.5) return 'mid';
  return 'high';
}

function depthZoneLabel(depth: number) {
  if (depth < 0.7) return 'Underbacked';
  if (depth < 1.5) return 'Watch zone';
  return 'Well covered';
}

type MapPoint = {
  store: string;
  shortLabel: string;
  depth: number;
  fill: string;
  isCurrent: boolean;
};

function shortStoreLabel(name: string) {
  return name
    .replace(/^(Kia|Toyota|Honda|Ford|Chevy|Chevrolet|Hyundai|Nissan|BMW|Mercedes) of /i, '')
    .replace(/^The /i, '')
    .trim();
}

function CoverageXTick(props: {
  x?: number;
  y?: number;
  payload?: { value?: string };
  chartData: MapPoint[];
  angled?: boolean;
}) {
  const { x = 0, y = 0, payload, chartData, angled } = props;
  const point = chartData.find((d) => d.store === payload?.value || d.shortLabel === payload?.value);
  const isCurrent = Boolean(point?.isCurrent);
  const raw = point
    ? isCurrent
      ? `${point.shortLabel} (you)`
      : point.shortLabel
    : String(payload?.value ?? '');
  const max = angled ? 12 : 14;
  const label = raw.length > max + 2 ? `${raw.slice(0, max)}…` : raw;

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={angled ? 10 : 14}
        textAnchor={angled ? 'end' : 'middle'}
        fontSize={11}
        fontWeight={isCurrent ? 700 : 500}
        letterSpacing={isCurrent ? '0.01em' : undefined}
        fill={isCurrent ? 'var(--blue)' : 'var(--t2)'}
        transform={angled ? 'rotate(-28)' : undefined}
      >
        {label}
      </text>
    </g>
  );
}

function CoverageDot(props: {
  cx?: number;
  cy?: number;
  payload?: MapPoint;
}) {
  const { cx = 0, cy = 0, payload } = props;
  if (!payload || cx == null || cy == null) return null;
  const isCurrent = payload.isCurrent;
  const r = isCurrent ? 7 : 5.5;

  return (
    <g>
      {isCurrent ? (
        <circle
          cx={cx}
          cy={cy}
          r={r + 4}
          fill="none"
          stroke="var(--blue)"
          strokeOpacity={0.55}
          strokeWidth={2}
        />
      ) : null}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={payload.fill}
        stroke="var(--s3)"
        strokeWidth={2.5}
      />
      {/* Value pill */}
      <rect
        x={cx - 14}
        y={cy - (isCurrent ? 28 : 26)}
        width={28}
        height={16}
        rx={8}
        fill="var(--s3)"
        stroke="color-mix(in oklab, var(--t1) 10%, transparent)"
        strokeWidth={1}
      />
      <text
        x={cx}
        y={cy - (isCurrent ? 16.5 : 14.5)}
        textAnchor="middle"
        fontSize={10.5}
        fontWeight={700}
        fill="var(--t1)"
        className="tabular-nums"
      >
        {payload.depth.toFixed(1)}
      </text>
    </g>
  );
}

function CoverageTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ payload?: MapPoint; value?: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  const color = point.fill;

  return (
    <div className="min-w-[168px] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-3 shadow-[0_12px_32px_rgba(0,0,0,0.18)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
            {String(label)}
          </p>
          {point.isCurrent ? (
            <p className="mt-0.5 text-[11px] font-semibold text-[color:var(--blue)]">Current branch</p>
          ) : (
            <p className={cn('mt-0.5 text-[11px]', PR.faint)}>{depthZoneLabel(point.depth)}</p>
          )}
        </div>
        <span
          className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums"
          style={{
            color,
            background: `color-mix(in oklab, ${color} 14%, transparent)`,
          }}
        >
          {point.depth.toFixed(1)}
        </span>
      </div>
      <div className="mt-2.5 h-px bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]" />
      <p className={cn('mt-2 text-[12px]', PR.dim)}>Avg backup depth across key roles</p>
    </div>
  );
}

export function CoverageMapPanel({
  bench,
  activeStoreName,
}: {
  bench: BenchStrengthRow[];
  activeStoreName: string | null;
}) {
  const allBranches = useMemo(
    () => [...bench].sort((a, b) => a.store.localeCompare(b.store)),
    [bench],
  );

  const chartData: MapPoint[] = useMemo(
    () =>
      allBranches.map((row) => ({
        store: row.store,
        shortLabel: shortStoreLabel(row.store),
        depth: row.avgBackupDepth,
        fill: depthColor(row.avgBackupDepth),
        isCurrent: Boolean(activeStoreName && row.store === activeStoreName),
      })),
    [allBranches, activeStoreName],
  );

  const angled = chartData.length > 5;
  const avgDepth =
    chartData.length > 0
      ? Math.round(
          (chartData.reduce((s, d) => s + d.depth, 0) / chartData.length) * 10,
        ) / 10
      : 0;

  if (bench.length === 0) {
    return (
      <PeoplePanel className={cn(PR.radiusLg, 'px-6 pb-5 pt-[22px]')}>
        <CardHeading
          icon={MapIcon}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Coverage Map"
          subtitle="All branches in your portfolio"
        />
        <PeopleEmptyState
          icon={MapIcon}
          title="No branches yet"
          detail="Coverage Map appears once stores are mapped under this owner account."
        />
      </PeoplePanel>
    );
  }

  return (
    <PeoplePanel className={cn(PR.radiusLg, 'overflow-hidden p-0')}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
        <CardHeading
          icon={MapIcon}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Coverage Map"
          subtitle={`${chartData.length} branches · Avg backup depth across your portfolio`}
        />
        <div className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] bg-[color:var(--s4)]/55 px-3 py-2 text-right">
          <p className={cn('text-[10.5px] font-semibold uppercase tracking-[0.06em]', PR.faint)}>
            Portfolio avg
          </p>
          <p
            className="mt-0.5 text-[18px] font-bold tabular-nums tracking-[-0.03em]"
            style={{ color: depthColor(avgDepth) }}
          >
            {avgDepth.toFixed(1)}
          </p>
        </div>
      </div>

      <div className={cn('px-3 pt-3 sm:px-4', angled ? 'h-[340px]' : 'h-[300px]')}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 32, right: 40, left: 0, bottom: angled ? 52 : 24 }}
          >
            <CartesianGrid
              stroke={CHART_GRID.stroke}
              strokeDasharray="3 6"
              vertical={false}
              strokeOpacity={0.85}
            />
            <XAxis
              dataKey="store"
              interval={0}
              tickLine={false}
              axisLine={false}
              tick={(tickProps) => (
                <CoverageXTick {...tickProps} chartData={chartData} angled={angled} />
              )}
              height={angled ? 58 : 36}
              padding={{ left: 12, right: 12 }}
            />
            <YAxis
              domain={[0, 2]}
              ticks={[0, 0.5, 1, 1.5, 2]}
              tickFormatter={(v) => Number(v).toFixed(1)}
              width={34}
              {...CHART_AXIS}
              axisLine={false}
              tickMargin={6}
            />
            <Tooltip
              cursor={{
                stroke: 'color-mix(in oklab, var(--blue) 35%, transparent)',
                strokeWidth: 1.5,
                strokeDasharray: '4 4',
              }}
              content={<CoverageTooltip />}
            />

            <Line
              type="monotone"
              dataKey="depth"
              name="Avg backup depth"
              stroke="var(--blue)"
              strokeWidth={2.25}
              strokeOpacity={0.85}
              dot={(dotProps) => <CoverageDot {...dotProps} />}
              activeDot={false}
              isAnimationActive
              animationDuration={700}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--line2)] px-5 py-3.5 sm:px-6">
        {(
          [
            { label: 'Under 0.7', hint: 'Exposure' },
            { label: '0.7–1.5', hint: 'Watch' },
            { label: '1.5+', hint: 'Covered' },
          ] as const
        ).map((item) => (
          <div
            key={item.label}
            className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] bg-[color:var(--s4)]/40 px-2.5 py-1"
          >
            <span
              className="size-2 shrink-0 rounded-full bg-[color:var(--blue)]"
              aria-hidden
            />
            <span className="text-[11.5px] font-medium text-[color:var(--t2)]">{item.label}</span>
            <span className={cn('text-[11px]', PR.faint)}>· {item.hint}</span>
          </div>
        ))}
      </div>
    </PeoplePanel>
  );
}

export { depthColor, depthZone };
