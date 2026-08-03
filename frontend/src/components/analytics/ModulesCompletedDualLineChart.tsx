'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

export type ModulesCompletedRepSlice = { name: string; modules: number };

export type ModulesCompletedPoint = {
  label: string;
  /** Total modules finished in the bucket (primary series). */
  completed: number;
  /** Program “pace” / benchmark curve (secondary series). */
  benchmark: number;
  /** Who completed how many , surfaced in tooltip and optional on-chart labels. */
  byRep: ModulesCompletedRepSlice[];
};

/** Single-rep view: primary = that rep’s modules per bucket; benchmark = cohort avg per rep. */
export function buildMemberViewSeries(
  base: ModulesCompletedPoint[],
  memberName: string | null,
): ModulesCompletedPoint[] {
  if (!memberName) return base;
  return base.map((p) => {
    const mine = p.byRep.find((r) => r.name === memberName);
    const completed = mine?.modules ?? 0;
    const cohortAvg = p.byRep.length
      ? Math.max(1, Math.round(p.completed / p.byRep.length))
      : p.benchmark;
    return {
      ...p,
      completed,
      benchmark: cohortAvg,
      byRep: mine ? [{ name: memberName, modules: completed }] : [],
    };
  });
}

type Props = {
  points: ModulesCompletedPoint[];
  className?: string;
  /** Legend labels for the two series */
  primaryLabel?: string;
  secondaryLabel?: string;
  /** Right-side hint; omit for default copy */
  helperText?: string;
};

const VIEW_W = 800;
const VIEW_H = 340;
const PAD = 56;
const PLOT_BOTTOM = 300;

function generateSmoothPath(
  values: number[],
  maxValue: number,
  height = VIEW_H,
  isArea: boolean,
): string {
  const width = VIEW_W;
  const padding = PAD;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;
  const safeMax = maxValue <= 0 ? 1 : maxValue;

  if (values.length < 2) return '';

  const pts = values.map((value, index) => ({
    x: padding + (index / (values.length - 1)) * chartWidth,
    y: padding + (1 - value / safeMax) * chartHeight,
  }));

  let path = `M ${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const cp1x = prev.x + (curr.x - prev.x) * 0.5;
    const cp1y = prev.y;
    const cp2x = curr.x - (next ? (next.x - curr.x) * 0.3 : 0);
    const cp2y = curr.y;
    path += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${curr.x},${curr.y}`;
  }
  if (isArea) {
    path += ` L ${pts[pts.length - 1].x},${height - padding} L ${padding},${height - padding} Z`;
  }
  return path;
}

function pointCoords(
  values: number[],
  maxValue: number,
  index: number,
): { x: number; y: number } {
  const chartWidth = VIEW_W - PAD * 2;
  const chartHeight = VIEW_H - PAD * 2;
  const safeMax = maxValue <= 0 ? 1 : maxValue;
  const x = PAD + (index / (values.length - 1)) * chartWidth;
  const y = PAD + (1 - values[index] / safeMax) * chartHeight;
  return { x, y };
}

/**
 * Wireframe-style smooth dual-line + area chart (SVG), themed for SalesNest workspace tokens.
 * Tooltip lists each learner’s module count for the hovered period.
 */
export function ModulesCompletedDualLineChart({
  points,
  className,
  primaryLabel = 'Modules completed',
  secondaryLabel = 'Program pace',
  helperText = 'Hover a point for per-rep breakdown',
}: Props) {
  const uid = useId().replace(/:/g, '');
  const patternId = `mc-grid-${uid}`;

  const [hovered, setHovered] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    const t = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(t);
  }, [points]);

  const completed = useMemo(() => points.map((p) => p.completed), [points]);
  const benchmark = useMemo(() => points.map((p) => p.benchmark), [points]);
  const labels = useMemo(() => points.map((p) => p.label), [points]);

  const maxValue = useMemo(() => {
    const m = Math.max(...completed, ...benchmark, 1);
    return m * 1.08;
  }, [completed, benchmark]);

  const pathCompleted = useMemo(() => generateSmoothPath(completed, maxValue, VIEW_H, false), [completed, maxValue]);
  const pathBench = useMemo(() => generateSmoothPath(benchmark, maxValue, VIEW_H, false), [benchmark, maxValue]);
  const areaCompleted = useMemo(() => generateSmoothPath(completed, maxValue, VIEW_H, true), [completed, maxValue]);
  const areaBench = useMemo(() => generateSmoothPath(benchmark, maxValue, VIEW_H, true), [benchmark, maxValue]);

  const lastC = completed[completed.length - 1] ?? 0;
  const lastB = benchmark[benchmark.length - 1] ?? 0;

  const hoverX = hovered != null ? pointCoords(completed, maxValue, hovered).x : null;
  const hoverRow = hovered != null ? points[hovered] : null;

  return (
    <div className={cn('relative w-full', className)}>
      {/* Legend , top row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 text-[12px] sm:mb-5">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full border-2 border-[color:var(--blue)] bg-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]" />
            <span className="text-[color:var(--t2)]">{primaryLabel}</span>
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">{lastC}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full border-2 border-[color:var(--t3)] bg-[color:var(--s2)]" />
            <span className="text-[color:var(--t2)]">{secondaryLabel}</span>
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">{lastB}</span>
          </div>
        </div>
        <p className="text-[11px] text-[color:var(--t3)]">Hover a point for per-rep breakdown</p>
      </div>

      <div className="relative min-h-[260px] w-full sm:min-h-[300px]">
        <svg
          className="h-full w-full touch-manipulation"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Modules completed over time"
          onPointerLeave={() => setHovered(null)}
        >
          <defs>
            <pattern id={patternId} width="40" height="30" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 30"
                fill="none"
                stroke="var(--chart-grid-soft)"
                strokeWidth={1}
              />
            </pattern>
          </defs>
          <rect width={VIEW_W} height={VIEW_H} fill={`url(#${patternId})`} />

          {/* Areas */}
          <path
            d={areaBench}
            fill="var(--chart-area-muted)"
            className={cn('transition-opacity duration-500', ready ? 'opacity-100' : 'opacity-0')}
          />
          <path
            d={areaCompleted}
            fill="color-mix(in oklab, var(--blue) 14%, transparent)"
            className={cn('transition-opacity duration-500 delay-75', ready ? 'opacity-100' : 'opacity-0')}
          />

          {/* Lines */}
          <path
            d={pathBench}
            fill="none"
            stroke="var(--t3)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray="6 5"
            className={cn('transition-opacity duration-500', ready ? 'opacity-100' : 'opacity-0')}
          />
          <path
            d={pathCompleted}
            fill="none"
            stroke="var(--blue)"
            strokeWidth={2.5}
            strokeLinecap="round"
            className={cn('transition-opacity duration-500 delay-100', ready ? 'opacity-100' : 'opacity-0')}
          />

          {/* Hit targets + dots */}
          {labels.map((_, index) => {
            const { x, y: yc } = pointCoords(completed, maxValue, index);
            const { y: yb } = pointCoords(benchmark, maxValue, index);
            const hitW = Math.max(24, VIEW_W / Math.max(4, labels.length * 2));
            return (
              <g key={labels[index]}>
                <rect
                  x={x - hitW / 2}
                  y={PAD - 8}
                  width={hitW}
                  height={PLOT_BOTTOM - PAD + 16}
                  fill="transparent"
                  className="cursor-crosshair"
                  onPointerEnter={() => setHovered(index)}
                />
                <circle
                  cx={x}
                  cy={yb}
                  r={hovered === index ? 4.5 : 2.5}
                  fill="var(--t3)"
                  stroke="var(--s3)"
                  strokeWidth={1}
                  className="pointer-events-none transition-all duration-150"
                />
                <circle
                  cx={x}
                  cy={yc}
                  r={hovered === index ? 6 : 3.5}
                  fill="var(--blue)"
                  stroke="var(--chart-dot-ring)"
                  strokeWidth={hovered === index ? 2 : 1.25}
                  className="pointer-events-none transition-all duration-150"
                />
                {(() => {
                  const row = points[index];
                  if (!row?.byRep?.length) return null;
                  const top = [...row.byRep].sort((a, b) => b.modules - a.modules)[0];
                  const first = top.name.split(/\s+/)[0] ?? top.name;
                  return (
                    <text
                      x={x}
                      y={yc - 12}
                      textAnchor="middle"
                      fill="var(--t2)"
                      fontSize={9}
                      fontWeight={600}
                      className="pointer-events-none select-none"
                    >
                      {first} · {top.modules}
                    </text>
                  );
                })()}
              </g>
            );
          })}

          {/* X labels */}
          {labels.map((date, index) => {
            const { x } = pointCoords(completed, maxValue, index);
            return (
              <text
                key={date}
                x={x}
                y={PLOT_BOTTOM + 22}
                textAnchor="middle"
                fill="var(--t2)"
                fontSize={11}
                fontWeight={500}
                className="select-none"
              >
                {date}
              </text>
            );
          })}

          {/* Hover guide */}
          {hoverX != null && (
            <line
              x1={hoverX}
              x2={hoverX}
              y1={PAD - 4}
              y2={PLOT_BOTTOM}
              stroke="var(--chart-hover-guide)"
              strokeWidth={1}
              className="pointer-events-none"
            />
          )}
        </svg>

        {/* HTML tooltip , per-rep “who completed what” */}
        {hoverRow != null && hovered != null && hoverX != null && (
          <div
            className="pointer-events-none absolute bottom-1 z-20 min-w-[200px] max-w-[min(100%,280px)] rounded-[10px] border border-[color:var(--line2)] px-3 py-2.5 shadow-xl"
            style={{
              background: 'var(--s2)',
              left: `${(hoverX / VIEW_W) * 100}%`,
              transform: 'translateX(-50%)',
            }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
              {hoverRow.label}
            </p>
            <p className="mt-1 text-[13px] font-semibold text-[color:var(--t1)]">
              <span className="font-normal text-[color:var(--t2)]">Completed </span>
              {hoverRow.completed}
              <span className="font-normal text-[color:var(--t2)]"> · Pace </span>
              {hoverRow.benchmark}
            </p>
            <ul className="mt-2 max-h-[140px] space-y-1 overflow-y-auto border-t border-[color:var(--line2)] pt-2 text-[11px]">
              {hoverRow.byRep.map((r) => (
                <li key={r.name} className="flex justify-between gap-3 text-[color:var(--t1)]">
                  <span className="min-w-0 truncate text-[color:var(--t2)]">{r.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums text-[color:var(--blue)]">{r.modules}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

