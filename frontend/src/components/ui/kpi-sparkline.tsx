'use client';

import { useMemo } from 'react';
import { cn } from '@/lib/utils';

export type KpiSparklineProps = {
  /** Series values (length ≥ 2). Last point should match the headline metric. */
  values: number[];
  className?: string;
  /** Stroke color (CSS color). */
  stroke?: string;
};

/**
 * Lightweight SVG sparkline inspired by mini line charts (no Recharts = no ResizeObserver per card).
 * Uses opacity animation (compositor-friendly) instead of stroke-dashoffset to limit repaints.
 */
export function KpiSparkline({ values, className, stroke = 'currentColor' }: KpiSparklineProps) {
  const w = 120;
  const h = 32;
  const { pathD, min, max } = useMemo(() => {
    const safe = values.length >= 2 ? values : [0, 0];
    const minV = Math.min(...safe);
    const maxV = Math.max(...safe);
    const span = Math.max(maxV - minV, 1e-6);
    const padY = 3;
    const innerH = h - padY * 2;
    const d = safe
      .map((v, i) => {
        const x = (i / (safe.length - 1)) * w;
        const y = padY + innerH - ((v - minV) / span) * innerH;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ');
    return { pathD: d, min: minV, max: maxV };
  }, [values, h, w]);

  const midY = useMemo(() => {
    const span = Math.max(max - min, 1e-6);
    const padY = 3;
    const innerH = h - padY * 2;
    return padY + innerH - ((0 - min) / span) * innerH;
  }, [h, max, min]);

  const zeroInRange = min <= 0 && max >= 0;

  return (
    <div
      className={cn('relative h-8 w-full [contain:paint]', className)}
      style={{ color: stroke }}
      aria-hidden
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-full w-full overflow-visible"
        preserveAspectRatio="none"
        role="presentation"
      >
        {zeroInRange ? (
          <line
            x1={0}
            x2={w}
            y1={midY}
            y2={midY}
            className="stroke-[color:var(--line2)] opacity-55"
            strokeWidth={1}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        ) : (
          <line
            x1={0}
            x2={w}
            y1={h / 2}
            y2={h / 2}
            className="stroke-white/[0.06] dark:stroke-white/[0.08]"
            strokeWidth={1}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <path
          d={pathD}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="kpi-sparkline-path"
        />
      </svg>
    </div>
  );
}
