'use client';

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

export type ChartDatum = Record<string, string | number | null | undefined>;
export type Point = [number, number];
export type ChartCurve = 'linear' | 'smooth' | 'step';
export type ValueFormat =
  | 'number'
  | 'compact'
  | 'currency'
  | 'percent'
  | ((v: number) => string);

export type ChartSeries = {
  key: string;
  label: string;
  color?: string;
};

export type ChartSurface = 'dark' | 'light' | 'auto';

export type ChartBaseProps = {
  title?: string;
  description?: string;
  titleSize?: 'sm' | 'md' | 'lg';
  surface?: ChartSurface;
  accent?: string;
  palette?: string[];
  icon?: ReactNode | null;
  radius?: number | string;
  bare?: boolean;
  animate?: boolean;
  duration?: number;
  delay?: number;
  once?: boolean;
  valueFormat?: ValueFormat;
  currency?: string;
  decimals?: number;
  className?: string;
};

export type ChartTheme = {
  bg: string;
  fg: string;
  muted: string;
  subtle: string;
  grid: string;
  accent: string;
  card: string;
  border: string;
};

const DEFAULT_PALETTE = [
  '#4f8ef7',
  '#14b8a6',
  '#8b5cf6',
  '#f59e0b',
  '#ef4444',
  '#06b6d4',
  '#84cc16',
  '#ec4899',
];

export function toNumber(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function chartTheme(surface: ChartSurface = 'dark', accent?: string): ChartTheme {
  const isLight =
    surface === 'light' ||
    (surface === 'auto' &&
      typeof window !== 'undefined' &&
      !document.documentElement.classList.contains('dark'));

  if (isLight) {
    return {
      bg: '#ffffff',
      fg: '#0f172a',
      muted: '#64748b',
      subtle: '#94a3b8',
      grid: 'rgba(100,116,139,0.28)',
      accent: accent ?? '#4f8ef7',
      card: '#ffffff',
      border: 'rgba(15,23,42,0.1)',
    };
  }
  return {
    bg: '#161618',
    fg: '#f4f4f5',
    muted: '#a1a1aa',
    subtle: '#71717a',
    grid: 'rgba(161,161,170,0.22)',
    accent: accent ?? '#4f8ef7',
    card: '#161618',
    border: 'rgba(255,255,255,0.1)',
  };
}

export function resolveSeries(
  series: ChartSeries[],
  theme: ChartTheme,
  palette?: string[],
) {
  const colors = palette?.length ? palette : DEFAULT_PALETTE;
  return series.map((s, i) => ({
    ...s,
    color: s.color ?? colors[i % colors.length] ?? theme.accent,
    texture: 'solid' as const,
  }));
}

export function createFormatter(
  format: ValueFormat = 'number',
  opts?: { currency?: string; decimals?: number },
): (v: number) => string {
  if (typeof format === 'function') return format;
  const decimals = opts?.decimals;
  if (format === 'currency') {
    return (v) =>
      new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: opts?.currency ?? 'USD',
        maximumFractionDigits: decimals ?? 0,
      }).format(v);
  }
  if (format === 'percent') {
    return (v) =>
      `${new Intl.NumberFormat('en-US', {
        maximumFractionDigits: decimals ?? 1,
      }).format(v)}%`;
  }
  if (format === 'compact') {
    return (v) =>
      new Intl.NumberFormat('en-US', {
        notation: 'compact',
        maximumFractionDigits: decimals ?? 1,
      }).format(v);
  }
  return (v) =>
    new Intl.NumberFormat('en-US', {
      maximumFractionDigits: decimals ?? (Number.isInteger(v) ? 0 : 1),
    }).format(v);
}

/** Nice axis ticks (Wilkinson-ish). */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (min === max) {
    const pad = Math.abs(min) || 1;
    return niceTicks(min - pad, max + pad, count);
  }
  const span = max - min;
  const step0 = span / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(Math.abs(step0)));
  const norm = step0 / mag;
  const niceNorm = norm <= 1.5 ? 1 : norm <= 3 ? 2 : norm <= 7 ? 5 : 10;
  const step = niceNorm * mag;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step * 0.5; v += step) {
    ticks.push(Math.round(v * 1e9) / 1e9);
  }
  return ticks.length ? ticks : [min, max];
}

function catmullRom(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  t = 0.5,
): string {
  const d1x = (p2[0] - p0[0]) * t;
  const d1y = (p2[1] - p0[1]) * t;
  const d2x = (p3[0] - p1[0]) * t;
  const d2y = (p3[1] - p1[1]) * t;
  return `C${p1[0] + d1x / 3},${p1[1] + d1y / 3} ${p2[0] - d2x / 3},${p2[1] - d2y / 3} ${p2[0]},${p2[1]}`;
}

export function linePath(points: Point[], curve: ChartCurve = 'smooth'): string {
  if (!points.length) return '';
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
  if (curve === 'linear') {
    return points
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`)
      .join('');
  }
  if (curve === 'step') {
    let d = `M${points[0][0]},${points[0][1]}`;
    for (let i = 1; i < points.length; i++) {
      d += `H${points[i][0]}V${points[i][1]}`;
    }
    return d;
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    d += catmullRom(p0, p1, p2, p3);
  }
  return d;
}

export function useChartReveal(once = true, animated = true) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduce = useReducedMotion() ?? false;
  const inView = useInView(ref, { once, amount: 0.25 });
  const still = reduce || !animated;
  const shown = still || inView;
  return { ref, shown, still };
}

export function ChartPattern({
  id,
  color,
  texture,
}: {
  id: string;
  color: string;
  texture: 'hatch' | 'dots' | 'solid';
  theme: ChartTheme;
}) {
  if (texture === 'hatch') {
    return (
      <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke={color} strokeWidth="1.5" />
      </pattern>
    );
  }
  return (
    <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse">
      <circle cx="1.25" cy="1.25" r="1.1" fill={color} />
      <circle cx="3.75" cy="3.75" r="1.1" fill={color} />
    </pattern>
  );
}

export function ChartLegend({
  series,
  theme,
  hidden,
  onToggle,
}: {
  series: { key: string; label: string; color: string; texture?: string }[];
  theme: ChartTheme;
  hidden: Set<string>;
  onToggle: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {series.map((s) => {
        const off = hidden.has(s.key);
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => onToggle(s.key)}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium transition-opacity',
              off ? 'opacity-40' : 'opacity-100',
            )}
            style={{ borderColor: theme.border, color: theme.fg }}
          >
            <span className="size-2 rounded-full" style={{ background: s.color }} />
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

export function ChartTooltip({
  open,
  x,
  y,
  width,
  title,
  rows,
  theme,
}: {
  open: boolean;
  x: number;
  y: number;
  width: number;
  title?: string;
  rows: { label: string; value: string; color: string }[];
  theme: ChartTheme;
}) {
  if (!open || !rows.length) return null;
  const left = Math.min(Math.max(x + 12, 8), Math.max(8, width - 180));
  return (
    <div
      className="pointer-events-none absolute z-20 min-w-[140px] rounded-xl border px-3 py-2 shadow-lg"
      style={{
        left,
        top: Math.max(8, y - 48),
        background: theme.card,
        borderColor: theme.border,
        color: theme.fg,
      }}
    >
      {title ? (
        <p className="mb-1.5 text-[11px] font-medium" style={{ color: theme.muted }}>
          {title}
        </p>
      ) : null}
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full" style={{ background: r.color }} />
              {r.label}
            </span>
            <span className="tabular-nums font-semibold">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChartCard({
  theme,
  title,
  description,
  titleSize = 'md',
  value,
  delta,
  icon,
  radius,
  bare,
  className,
  children,
}: {
  theme: ChartTheme;
  title?: string;
  description?: string;
  titleSize?: 'sm' | 'md' | 'lg';
  value?: ReactNode;
  delta?: number;
  icon?: ReactNode | null;
  radius?: number | string;
  bare?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const titleCls =
    titleSize === 'lg' ? 'text-lg' : titleSize === 'sm' ? 'text-sm' : 'text-base';

  if (bare) {
    return <div className={cn('w-full', className)}>{children}</div>;
  }

  return (
    <div
      className={cn(
        'w-full overflow-hidden border p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
        className,
      )}
      style={{
        background: theme.card,
        borderColor: theme.border,
        borderRadius: radius ?? 16,
        color: theme.fg,
      }}
    >
      {(title || value != null) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? (
              <div className="flex items-center gap-2">
                {icon ? <span className="opacity-70">{icon}</span> : null}
                <h3 className={cn('font-semibold tracking-tight', titleCls)}>{title}</h3>
              </div>
            ) : null}
            {description ? (
              <p className="mt-1 text-xs" style={{ color: theme.muted }}>
                {description}
              </p>
            ) : null}
            {value != null ? (
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <span className="text-3xl font-semibold tracking-tight tabular-nums">{value}</span>
                {delta != null ? (
                  <span
                    className={cn(
                      'mb-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                      delta >= 0
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
                    )}
                  >
                    {delta >= 0 ? '+' : ''}
                    {Math.round(delta * 10) / 10}%
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      )}
      {children}
    </div>
  );
}

/** Lightweight loading shimmer for chart slots. */
export function ChartLoading({ className, height = 220 }: { className?: string; height?: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40',
        className,
      )}
      style={{ height }}
      aria-busy
      aria-label="Loading chart"
    >
      <motion.div
        className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/10"
        initial={{ x: '-100%' }}
        animate={{ x: on ? '320%' : '-100%' }}
        transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
      />
      <svg className="absolute inset-x-4 bottom-6 top-8 w-[calc(100%-2rem)] opacity-40" viewBox="0 0 400 120" preserveAspectRatio="none">
        <path
          d="M0 90 C40 70 70 100 110 75 S180 40 220 55 S300 95 340 60 S380 30 400 45"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="text-[color:var(--blue)]"
        />
      </svg>
    </div>
  );
}
