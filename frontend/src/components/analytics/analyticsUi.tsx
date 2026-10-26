'use client';

import type { ComponentType, ReactNode } from 'react';
import { Children, useState } from 'react';
import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { Reveal } from '@/components/analytics/ui/Reveal';
import { MOTION, TIMELINE, useAnalyticsMotion } from '@/components/analytics/ui/motion';
import { Check, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';

/* ── Type ramp ───────────────────────────────────────────────────────────────
   Every admin analytics surface draws from these six steps. Add a step here
   rather than introducing a one-off size inside a view. */

/** No automatic line-break hyphenation on analytics copy. */
export const ANALYTICS_HYPHENS_NONE = '[hyphens:none]';

/** Root wrapper for workspace analytics routes. */
export const ANALYTICS_PAGE_ROOT_CLASS = cn(
  ANALYTICS_HYPHENS_NONE,
  '[&_*]:[hyphens:none]',
);

export const A_EYEBROW =
  'text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)] [hyphens:none]';
export const A_VIEW_TITLE =
  'text-sn-lg font-semibold leading-[1.25] tracking-[-0.025em] text-[color:var(--t1)] [hyphens:none]';
export const A_CARD_TITLE =
  'text-sn-base font-semibold leading-[1.35] tracking-[-0.02em] text-[color:var(--t1)] [hyphens:none]';
export const A_BODY =
  'text-sn-sm leading-[1.55] text-[color:color-mix(in_oklab,var(--t1)_84%,var(--t2))] [hyphens:none]';
export const A_META =
  'text-sn-xs leading-[1.5] text-[color:color-mix(in_oklab,var(--t1)_32%,var(--t2))] [hyphens:none]';
export const A_NUM =
  'font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)] [hyphens:none]';

export const A_FOCUS =
  'outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]';

/** Vertical rhythm between top-level blocks — matches Learning Analytics / enterprise pages. */
export const A_VIEW_STACK = 'space-y-5 sm:space-y-6';
/** Padding used by every analytics card so cards line up across views. */
export const A_CARD_PAD = 'p-4 sm:p-5';

export const A_EASE = [0.16, 1, 0.3, 1] as const;

export const A_ITEM: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.42, ease: A_EASE },
  },
};

export const A_STAGGER: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.055, delayChildren: 0.04 } },
};

/** Staggered entrance for a view’s top-level blocks. */
export function ViewMotion({
  children,
  className,
  sequence = true,
}: {
  children: ReactNode;
  className?: string;
  /** When false, children own their own reveal timing (team tab). */
  sequence?: boolean;
}) {
  const ctx = useAnalyticsMotion();
  const reduce = useReducedMotion() === true;
  const [intro] = useState(() => {
    if (!ctx || reduce) return false;
    return ctx.sequence === 'full' || ctx.quickActive;
  });

  if (!ctx) {
    return (
      <motion.div
        className={cn(A_VIEW_STACK, className)}
        initial="hidden"
        animate="show"
        variants={A_STAGGER}
      >
        {children}
      </motion.div>
    );
  }

  if (!sequence || !intro) {
    return <div className={cn(A_VIEW_STACK, className)}>{children}</div>;
  }

  const items = Children.toArray(children).filter(Boolean);
  return (
    <div className={cn(A_VIEW_STACK, className)}>
      {items.map((child, index) => (
        <Reveal
          key={index}
          delay={
            index === 0
              ? TIMELINE.kpiCardsStart
              : TIMELINE.chartsRow1Start + (index - 1) * TIMELINE.chartsRow1Stagger
          }
        >
          {child}
        </Reveal>
      ))}
    </div>
  );
}

/* ── Tone ────────────────────────────────────────────────────────────────────
   Status colour resolves to theme tokens, never raw palette values, so the
   board stays legible in both light and dark mode. */

export type AnalyticsTone = 'green' | 'amber' | 'red' | 'info' | 'neutral';

type ToneStyle = {
  /** Foreground for small status text and icons. */
  fg: string;
  /** Solid accent rail / progress fill. */
  rail: string;
  /** Tinted chip background + foreground. */
  chip: string;
  /** Small status dot. */
  dot: string;
  /** Raw colour for SVG (recharts) fills and strokes. */
  svg: string;
};

export const TONE: Record<AnalyticsTone, ToneStyle> = {
  green: {
    fg: 'text-[color:var(--g)]',
    rail: 'bg-[color:var(--g)]',
    chip: 'bg-[color:var(--gt)] text-[color:var(--g)]',
    dot: 'bg-[color:var(--g)]',
    svg: 'var(--g)',
  },
  amber: {
    fg: 'text-[color:var(--a)]',
    rail: 'bg-[color:var(--a)]',
    chip: 'bg-[color:var(--at)] text-[color:var(--a)]',
    dot: 'bg-[color:var(--a)]',
    svg: 'var(--a)',
  },
  red: {
    fg: 'text-[color:var(--r)]',
    rail: 'bg-[color:var(--r)]',
    chip: 'bg-[color:var(--rt)] text-[color:var(--r)]',
    dot: 'bg-[color:var(--r)]',
    svg: 'var(--r)',
  },
  info: {
    fg: 'text-[color:var(--blue)]',
    rail: 'bg-[color:var(--blue)]',
    chip: 'bg-[color:var(--bt)] text-[color:var(--blue)]',
    dot: 'bg-[color:var(--blue)]',
    svg: 'var(--blue)',
  },
  neutral: {
    fg: 'text-[color:var(--t2)]',
    rail: 'bg-[color:var(--line)]',
    chip: 'bg-[color:var(--s2)] text-[color:var(--t2)]',
    dot: 'bg-[color:var(--t3)]',
    svg: 'var(--line)',
  },
};

/** Shared 0–100 grading so a 62 means the same thing on every chart and chip. */
export function scoreTone(value: number | null | undefined): AnalyticsTone {
  if (value == null || value <= 0) return 'neutral';
  if (value >= 70) return 'green';
  if (value >= 55) return 'amber';
  return 'red';
}

export function scoreToneClass(value: number | null | undefined): string {
  return TONE[scoreTone(value)].fg;
}

export function scoreToneSvg(value: number | null | undefined): string {
  return TONE[scoreTone(value)].svg;
}

/* ── Surfaces ────────────────────────────────────────────────────────────── */

export function AnalyticsCard({
  className,
  padded = true,
  children,
}: {
  className?: string;
  /** Off for cards whose header and body own their own edge-to-edge padding. */
  padded?: boolean;
  children: ReactNode;
}) {
  return (
    <motion.section
      variants={A_ITEM}
      transition={{ duration: 0.2, ease: A_EASE }}
      className={cn(ENTERPRISE_SURFACE_STATIC, padded && A_CARD_PAD, className)}
    >
      {children}
    </motion.section>
  );
}

/** Tinted glyph well used by workspace KPI cards and panel headers. */
export function IconWell({
  icon: Icon,
  shell = WORKSPACE_KPI_ICON_SHELL.neutral,
  className,
}: {
  icon: LucideIcon;
  shell?: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
        shell,
        className,
      )}
    >
      <Icon className="size-[18px]" strokeWidth={2} />
    </span>
  );
}

export function CardHeading({
  title,
  subtitle,
  action,
  icon,
  iconShell,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: LucideIcon;
  iconShell?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? <IconWell icon={icon} shell={iconShell} /> : null}
        <div className="min-w-0">
          <h3 className={cn(A_CARD_TITLE, 'leading-none')}>{title}</h3>
          {subtitle ? <p className={cn(A_META, 'mt-1')}>{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="w-full min-w-0 shrink-0 sm:w-auto sm:max-w-[420px]">{action}</div> : null}
    </div>
  );
}

export type MiniBarDatum = { label: string; value: number; display: string };

/**
 * Distribution chart sized for a KPI card. Bars scale against the largest value
 * in the set and cap their width, so one bar reads as a bar rather than a slab.
 * With no data the plot area keeps its height and draws a flat zero baseline.
 */
export function MiniBars({
  data,
  barClassName,
  max: barCount = 14,
  className,
}: {
  data: MiniBarDatum[];
  /** Bar fill — pass a per-card accent so neighbouring charts stay distinct. */
  barClassName: string;
  /** Bars to plot before truncating. */
  max?: number;
  className?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const shown = data.slice(0, barCount);
  const peak = Math.max(...shown.map((d) => d.value), 1);
  const active = hovered != null ? shown[hovered] : null;

  return (
    <span className={cn('relative block', className)}>
      {active ? (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2',
            'whitespace-nowrap rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
            'px-2.5 py-1.5 text-sn-xs leading-none shadow-[0_8px_24px_rgba(0,0,0,0.35)]',
          )}
        >
          <span className="font-semibold text-[color:var(--t1)]">{active.label}</span>
          <span className="ml-2 tabular-nums text-[color:var(--t2)]">{active.display}</span>
        </span>
      ) : null}

      {/* Fixed-width bars (not flex-grow) so 1–2 items stay thin ticks, not full-width slabs. */}
      <span aria-hidden className="flex h-9 items-end justify-start gap-[3px]">
        {shown.length === 0 ? (
          <span className={cn('h-[2px] w-full rounded-full opacity-40', barClassName)} />
        ) : (
          shown.map((d, i) => (
            <motion.span
              key={`${d.label}-${i}`}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              initial={{ height: '14%' }}
              animate={{ height: `${Math.max(14, Math.round((d.value / peak) * 100))}%` }}
              transition={{ duration: 0.5, delay: 0.06 + i * 0.035, ease: [0.16, 1, 0.3, 1] }}
              className={cn(
                'w-[5px] shrink-0 rounded-[2px] transition-opacity duration-150',
                barClassName,
                hovered != null && hovered !== i && 'opacity-35',
              )}
            />
          ))
        )}
      </span>
    </span>
  );
}

/** Count badge in a panel header, matching the team roster panels. */
export function CountPill({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1 text-sn-xs font-semibold tabular-nums text-[color:var(--t2)]">
      {children}
    </span>
  );
}

/**
 * Panel whose body is a full-bleed list. Header sits on a tinted band, the
 * same treatment the team roster panels use.
 */
export function ListPanel({
  icon,
  iconShell,
  title,
  description,
  count,
  action,
  children,
  className,
}: {
  icon: LucideIcon;
  iconShell?: string;
  title: string;
  description?: string;
  count?: number;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.section
      variants={A_ITEM}
      className={cn(ENTERPRISE_SURFACE_STATIC, 'flex min-w-0 flex-col overflow-hidden', className)}
    >
      <div className="flex items-start gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-5 py-4 sm:px-6">
        <IconWell icon={icon} shell={iconShell} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            {title}
          </h3>
        </div>
        {action ?? (count != null ? <CountPill>{count}</CountPill> : null)}
      </div>
      {children}
    </motion.section>
  );
}

/** Headline callout that opens a view, mirroring the team skills insight banner. */
export function InsightBanner({
  icon,
  iconShell = WORKSPACE_KPI_ICON_SHELL.blue,
  eyebrow,
  headline,
  action,
}: {
  icon: LucideIcon;
  iconShell?: string;
  eyebrow: string;
  headline: string;
  action?: ReactNode;
}) {
  return (
    <motion.section
      variants={A_ITEM}
      initial="hidden"
      animate="show"
      className={ENTERPRISE_SURFACE_STATIC}
    >
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="flex min-w-0 gap-3">
          <IconWell icon={icon} shell={iconShell} className="mt-0.5" />
          <div className="min-w-0">
            <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
              {eyebrow}
            </p>
            <p className="mt-1.5 text-sn-base font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
              {headline}
            </p>
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </motion.section>
  );
}

/** Heading for a group of cards that is not itself inside a card. */
export function GroupHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <h2 className={A_VIEW_TITLE}>{title}</h2>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function ToneChip({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: AnalyticsTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-sn-xs font-semibold leading-5',
        TONE[tone].chip,
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ── Progress bar ────────────────────────────────────────────────────────────
   One bar for the whole page. Decorative on purpose: every call site shows
   the same number as text beside it, so screen readers get it once. */

export function ProgressBar({
  value,
  tone = 'info',
  size = 'md',
  delay = 0,
  className,
}: {
  /** 0–100. Clamped, and given a sliver of width so an empty bar still reads. */
  value: number;
  tone?: AnalyticsTone;
  size?: 'xs' | 'sm' | 'md';
  delay?: number;
  className?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      aria-hidden
      className={cn(
        'w-full overflow-hidden rounded-full bg-[color:var(--s4)]',
        size === 'md' ? 'h-2' : size === 'sm' ? 'h-1.5' : 'h-1',
        className,
      )}
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${pct === 0 ? 0 : Math.max(pct, 2)}%` }}
        transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
        className={cn('h-full rounded-full', TONE[tone].rail)}
      />
    </div>
  );
}

/* ── Empty states ────────────────────────────────────────────────────────── */

/** Centered title + optional short hint for analytics empty regions. */
export function AnalyticsInlineEmpty({
  title,
  hint,
  className,
}: {
  title: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex w-full flex-col items-center justify-center text-center [hyphens:none]',
        className,
      )}
    >
      <p className="text-sn-sm font-medium text-[color:var(--t1)]">{title}</p>
      {hint ? (
        <p className="mt-1.5 max-w-[16rem] text-sn-xs leading-snug text-[color:var(--t3)]">{hint}</p>
      ) : null}
    </div>
  );
}

/**
 * "Nothing to do here" result. A positive outcome does not deserve the same
 * dashed placeholder weight as missing data, so it stays a single line.
 */
export function AllClearNote({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 flex items-center gap-2 text-sn-sm text-[color:var(--t2)]">
      <Check className="size-4 shrink-0 text-[color:var(--g)]" aria-hidden />
      {children}
    </p>
  );
}

export function EmptyPanel({
  title,
  hint,
  icon: Icon,
  className,
  minHeight = 140,
}: {
  title: string;
  hint?: string;
  icon?: ComponentType<{ className?: string }>;
  className?: string;
  minHeight?: number;
}) {
  return (
    <div
      style={{ minHeight }}
      className={cn(
        'flex h-full flex-col items-center justify-center gap-1 rounded-[12px]',
        'border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-5 py-6 text-center [hyphens:none]',
        className,
      )}
    >
      {Icon ? <Icon className="mb-1 size-4 text-[color:var(--t2)]" aria-hidden /> : null}
      <AnalyticsInlineEmpty title={title} hint={hint} />
    </div>
  );
}

/* ── Charts ──────────────────────────────────────────────────────────────── */

/** One height ramp so charts sitting side by side share a baseline. */
export const CHART_H = {
  sm: 'h-[210px]',
  md: 'h-[260px]',
  lg: 'h-[300px]',
} as const;

export const CHART_GRID = {
  stroke: 'var(--line2)',
  strokeDasharray: '4 4',
} as const;

export const CHART_AXIS = {
  tick: { fill: 'var(--t2)', fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

export const CHART_CURSOR = { stroke: 'var(--line2)', strokeWidth: 1 } as const;

/** Match Voice Session funnel / Practice activity area series. */
export const CHART_AREA_STROKE_WIDTH = 2;
export const CHART_AREA_DOT = { r: 2, strokeWidth: 0 } as const;
export const CHART_AREA_ACTIVE_DOT = { r: 4 } as const;
/** Below this many points, prefer a compact summary over a full-width chart. */
export const CHART_SPARSE_MIN_POINTS = 5;

/** Shared blue fill used by Voice funnel — reuse ids carefully (unique per chart instance). */
export function ChartAreaGradientDef({
  id,
  color = 'var(--blue)',
  topOpacity = 0.32,
}: {
  id: string;
  color?: string;
  topOpacity?: number;
}) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={color} stopOpacity={topOpacity} />
      <stop offset="55%" stopColor={color} stopOpacity={topOpacity * 0.35} />
      <stop offset="100%" stopColor={color} stopOpacity={0} />
    </linearGradient>
  );
}

/**
 * Mini trend polyline for tables. Scales to the series min/max so direction
 * is visible even when absolute values are close; nulls are skipped in the path.
 */
export function TrendSparkline({
  values,
  className,
  stroke = 'var(--blue)',
}: {
  values: Array<number | null | undefined>;
  className?: string;
  stroke?: string;
}) {
  const pts = values.map((v) => (v == null || Number.isNaN(v) ? null : Number(v)));
  const numeric = pts.filter((v): v is number => v != null);
  const w = 72;
  const h = 22;
  const padY = 2;

  if (numeric.length === 0) {
    return (
      <span className={cn('inline-flex h-[22px] w-[72px] items-center', className)} aria-hidden>
        <span className="h-px w-full bg-[color:var(--line2)]" />
      </span>
    );
  }

  if (numeric.length === 1) {
    const y = h / 2;
    return (
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        className={cn('overflow-visible', className)}
        aria-hidden
      >
        <circle cx={w - 4} cy={y} r={2.5} fill={stroke} />
        <line
          x1={4}
          y1={y}
          x2={w - 4}
          y2={y}
          stroke={stroke}
          strokeWidth={1.5}
          strokeOpacity={0.45}
        />
      </svg>
    );
  }

  const min = Math.min(...numeric);
  const max = Math.max(...numeric);
  const span = max - min || 1;
  const step = (w - 4) / Math.max(pts.length - 1, 1);
  const coords: string[] = [];
  pts.forEach((v, i) => {
    if (v == null) return;
    const x = 2 + i * step;
    const y = padY + (1 - (v - min) / span) * (h - padY * 2);
    coords.push(`${x},${y}`);
  });

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className={cn('overflow-visible', className)}
      aria-hidden
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}

/** Compact substitute when a chart would be mostly empty axes (sparse data). */
export function SparseChartSummary({
  title,
  hint,
  rows,
}: {
  title: string;
  hint?: string;
  rows: { label: string; value: string }[];
}) {
  return (
    <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-3 rounded-[10px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/20 px-4 py-5 text-center [hyphens:none]">
      <AnalyticsInlineEmpty title={title} hint={hint} />
      {rows.length > 0 ? (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li
              key={r.label}
              className="flex items-baseline justify-between gap-3 text-sn-xs"
            >
              <span className="text-[color:var(--t2)]">{r.label}</span>
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">{r.value}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

type TooltipRow = {
  name?: string | number;
  value?: string | number;
  color?: string;
  payload?: Record<string, unknown>;
};

/**
 * Tooltip that matches the app's card chrome. Pass as `content` so recharts
 * clones it with `active` / `payload` / `label`.
 */
export function ChartTooltip({
  active,
  payload,
  label,
  valueLabel,
  suffix = '',
  titleKey,
  extraLinesKey,
}: {
  active?: boolean;
  payload?: TooltipRow[];
  label?: string | number;
  /** Overrides the series name shown next to the value. */
  valueLabel?: string;
  suffix?: string;
  /** Datum field to use as the tooltip title instead of the axis label. */
  titleKey?: string;
  /** Datum field (string[]) for extra detail lines under the value. */
  extraLinesKey?: string;
}) {
  if (!active || !payload?.length) return null;
  const datum = payload[0]?.payload;
  const titleFromKey = titleKey && datum ? datum[titleKey] : undefined;
  const title = typeof titleFromKey === 'string' && titleFromKey ? titleFromKey : label;
  const extra =
    extraLinesKey && datum && Array.isArray(datum[extraLinesKey])
      ? (datum[extraLinesKey] as unknown[]).filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];

  return (
    <div className="max-w-[280px] rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
      {title != null && title !== '' ? (
        <p className="mb-1 text-sn-xs font-medium text-[color:var(--t2)]">{String(title)}</p>
      ) : null}
      {payload.map((row, i) => (
        <p
          key={`${row.name ?? i}`}
          className="flex items-center gap-2 text-sn-xs text-[color:var(--t2)]"
        >
          <span
            className="size-1.5 shrink-0 rounded-full"
            style={{ background: row.color || 'var(--blue)' }}
            aria-hidden
          />
          <span>{valueLabel ?? row.name}</span>
          <span className="font-semibold tabular-nums text-[color:var(--t1)]">
            {row.value}
            {suffix}
          </span>
        </p>
      ))}
      {extra.length > 0 ? (
        <ul className="mt-2 space-y-1 border-t border-[color:var(--line2)] pt-2">
          {extra.slice(0, 8).map((line) => (
            <li key={line} className="text-sn-xs leading-snug text-[color:var(--t2)]">
              {line}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
