'use client';

import type { KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { MetricDetailPanel, type MetricExplain } from '@/components/ui/metric-detail-panel';
import { ArrowDown, ArrowUp, BarChart2, Info } from 'lucide-react';
import type { AnalyticsAccent } from '@/components/analytics/analyticsAccent';
import { cn } from '@/lib/utils';
import { uiMetricPlaceholder } from '@/lib/ui/uiEmptyDash';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

function KpiInfoTip({ title, meaning }: { title: string; meaning: string }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
            aria-label={`About ${title}`}
          >
            <Info className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] px-2.5 py-1.5">
          <p className="text-xs leading-snug text-popover-foreground">{meaning}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/** Placeholder from the registry snippet (optional playground). */
export function StatisticsCardCounterExample() {
  const [count, setCount] = useState(0);

  return (
    <div className={cn('flex flex-col items-center gap-4 rounded-lg p-4')}>
      <h1 className="mb-2 text-2xl font-bold">Component Example</h1>
      <h2 className="text-xl font-semibold">{count}</h2>
      <div className="flex gap-2">
        <button type="button" onClick={() => setCount((p) => p - 1)}>
          -
        </button>
        <button type="button" onClick={() => setCount((p) => p + 1)}>
          +
        </button>
      </div>
    </div>
  );
}

export type WorkspaceKpiStatisticTone = 'up' | 'down' | 'neutral';

export type WorkspaceKpiStatisticCardProps = {
  title: string;
  valueDisplay: string;
  /** When omitted or empty, the delta pill is hidden (no comparison available). */
  deltaDisplay?: string;
  tone?: WorkspaceKpiStatisticTone;
  /** @deprecated No longer rendered; put the explanation in `explain` instead. */
  comparisonLead?: string;
  /** One short muted caption under the number. */
  priorDisplay?: string;
  priorClassName?: string;
  /** Tooltip on an (i) next to the title — use instead of a bottom caption when space is tight. */
  infoTip?: string;
  className?: string;
  /** Staggered entrance delay (ms) for row polish. */
  motionDelayMs?: number;
  /** Category glyph in the top-right (replaces the old overflow menu). */
  headerIcon?: LucideIcon;
  /** Shell around the icon: background, text, and optional ring — use low-opacity fills. */
  headerIconShellClassName?: string;
  /** When set, the card becomes a pressable filter/control. */
  onClick?: () => void;
  /** Selected/active filter state (used with onClick). */
  selected?: boolean;
  /** Accessible name when the card is interactive. */
  ariaLabel?: string;
  /** @deprecated The caption is always muted now. */
  priorMuted?: boolean;
  /** Optional class for the large metric value (e.g. danger / warning / success tones). */
  valueClassName?: string;
  /** Tinted wash so neighboring cards stay distinct in light mode. */
  accent?: AnalyticsAccent;
  /** When set (and no onClick), clicking opens a side panel that explains the number. */
  explain?: MetricExplain;
  /** Values over time, oldest first — draws an animated line chart. */
  trend?: number[];
  /**
   * Discrete series for an animated vertical bar chart (honest composition / samples).
   * Preferred over `progress` for overview tiles.
   */
  bars?: number[];
  /** Soften the last bar (e.g. remainder / not-meeting). */
  barsMuteLast?: boolean;
  /**
   * 0–100 fill for a thin horizontal meter under the caption.
   * Prefer this over `bars` for overview tiles — quieter and easier to scan.
   */
  progress?: number;
  loading?: boolean;
  /** Tighter tile for dense KPI rows (e.g. five cards in one line). */
  density?: 'default' | 'compact';
  /** Taller overview tile with a full-width chart band under the metric. */
  size?: 'default' | 'tall';
  /** Drop tile border, radius, and shadow so several cards read as one strip. */
  embedded?: boolean;
};

function DeltaPill({
  tone,
  deltaDisplay,
}: {
  tone: WorkspaceKpiStatisticTone;
  deltaDisplay: string;
}) {
  const up = tone === 'up';
  const neutral = tone === 'neutral';

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sn-xs font-semibold leading-none tabular-nums ring-1 ring-inset sm:text-sn-xs',
        '[font-variant-numeric:tabular-nums] [hyphens:none]',
        neutral && 'bg-[color:var(--s4)] text-[color:var(--t1)] ring-[color:var(--line2)]',
        up && 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:var(--gb)]',
        !neutral && !up && 'bg-[color:var(--rt)] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_30%,transparent)]',
      )}
      aria-label={
        neutral
          ? deltaDisplay === 'No data yet'
            ? 'No comparison data yet'
            : 'No change'
          : up
            ? 'Up versus prior period'
            : 'Down versus prior period'
      }
    >
      {neutral ? null : up ? <ArrowUp className="size-3.5 shrink-0 opacity-95" strokeWidth={2.5} /> : <ArrowDown className="size-3.5 shrink-0 opacity-95" strokeWidth={2.5} />}
      {deltaDisplay}
    </span>
  );
}

/**
 * KPI tile: muted title + optional category icon, dominant metric + pill delta,
 * quiet comparison line. Uses design tokens for contrast on dark shells.
 */
export type StatisticsCard1Props = {
  title: string;
  value: string;
  lastMonthValue: string;
  delta: number | null;
  suffix?: string;
};

export function StatisticsCard1({ title, value, lastMonthValue, delta, suffix }: StatisticsCard1Props) {
  const neutral = delta == null || Number.isNaN(delta) || Math.abs(delta) < 0.05;
  const tone: WorkspaceKpiStatisticTone = neutral ? 'neutral' : delta > 0 ? 'up' : 'down';
  const deltaDisplay = neutral ? '' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)}%`;

  return (
    <WorkspaceKpiStatisticCard
      title={title}
      valueDisplay={suffix ? `${value}${suffix}` : value}
      deltaDisplay={deltaDisplay}
      tone={tone}
      priorDisplay={`Last month: ${lastMonthValue}`}
    />
  );
}

const KPI_TILE_SURFACE =
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.04)] dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]';

const NUMBER_PARTS = /^([^\d-]*)(-?[\d,]*\.?\d+)(.*)$/;

/** Counts the numeric part of a display string up from zero on mount and when it changes. */
function useCountUpDisplay(display: string, durationMs = 700): string {
  const match = NUMBER_PARTS.exec(display);
  const target = match ? Number(match[2].replace(/,/g, '')) : NaN;
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    if (!Number.isFinite(target)) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setShown(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      setShown(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  if (!match || !Number.isFinite(target) || shown == null) return display;
  const decimals = (match[2].split('.')[1] ?? '').length;
  const grouped = match[2].includes(',');
  const body = grouped
    ? shown.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : shown.toFixed(decimals);
  return `${match[1]}${body}${match[3]}`;
}

const CHART_EASE = [0.22, 1, 0.36, 1] as const;

function strokeForTone(tone: WorkspaceKpiStatisticTone): string {
  if (tone === 'up') return 'stroke-[color:var(--g)]';
  if (tone === 'down') return 'stroke-[color:var(--r)]';
  return 'stroke-[color:var(--blue)]';
}

function fillForTone(tone: WorkspaceKpiStatisticTone): string {
  if (tone === 'up') return 'bg-[color:var(--g)]';
  if (tone === 'down') return 'bg-[color:var(--r)]';
  return 'bg-[color:var(--blue)]';
}

/** Full-width line chart — draws in on mount (honest series only). */
function KpiLineChart({
  values,
  tone,
  delayMs = 0,
  reduceMotion = false,
  tall = false,
}: {
  values: number[];
  tone: WorkspaceKpiStatisticTone;
  delayMs?: number;
  reduceMotion?: boolean;
  tall?: boolean;
}) {
  const pts = values.filter((v) => Number.isFinite(v));
  if (pts.length < 2) return null;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const w = 240;
  const h = tall ? 56 : 36;
  const d = pts
    .map((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={cn('w-full overflow-visible', tall ? 'h-14' : 'h-9')}
      preserveAspectRatio="none"
      aria-hidden
    >
      <motion.path
        d={d}
        fill="none"
        strokeWidth={tall ? 2.25 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className={strokeForTone(tone)}
        initial={reduceMotion ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.95, delay: delayMs / 1000 + 0.12, ease: CHART_EASE }}
      />
    </svg>
  );
}

/** Animated vertical bars — heights run up from zero on load. */
function KpiBarChart({
  values,
  tone,
  delayMs = 0,
  reduceMotion = false,
  tall = false,
  muteLast = false,
}: {
  values: number[];
  tone: WorkspaceKpiStatisticTone;
  delayMs?: number;
  reduceMotion?: boolean;
  tall?: boolean;
  /** Soften the last bar (e.g. remainder vs achieved). */
  muteLast?: boolean;
}) {
  const pts = values.filter((v) => Number.isFinite(v) && v >= 0);
  if (!pts.length) return null;
  const max = Math.max(...pts, 1);
  return (
    <div
      className={cn('flex w-full items-end gap-1.5', tall ? 'h-14' : 'h-9')}
      aria-hidden
    >
      {pts.map((v, i) => {
        const muted = muteLast && i === pts.length - 1;
        const pct = Math.max(6, (v / max) * 100);
        return (
          <motion.div
            key={`${i}-${v}`}
            className={cn(
              'min-w-0 flex-1 rounded-t-md',
              muted
                ? 'bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s4))]'
                : fillForTone(tone),
            )}
            initial={reduceMotion ? { height: `${pct}%` } : { height: 0 }}
            animate={{ height: `${pct}%` }}
            transition={{
              duration: 0.85,
              delay: reduceMotion ? 0 : delayMs / 1000 + 0.1 + i * 0.06,
              ease: CHART_EASE,
            }}
          />
        );
      })}
    </div>
  );
}

/** Quiet 0–100 meter — preferred for overview KPIs. */
function KpiMeter({
  value,
  tone,
  delayMs = 0,
  reduceMotion = false,
}: {
  value: number;
  tone: WorkspaceKpiStatisticTone;
  delayMs?: number;
  reduceMotion?: boolean;
}) {
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--s4)]"
      aria-hidden
    >
      <motion.div
        className={cn('h-full rounded-full', fillForTone(tone))}
        initial={reduceMotion ? { width: `${pct}%` } : { width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{
          duration: 0.7,
          delay: reduceMotion ? 0 : delayMs / 1000 + 0.08,
          ease: CHART_EASE,
        }}
      />
    </div>
  );
}

export function WorkspaceKpiStatisticCard({
  title,
  valueDisplay,
  deltaDisplay,
  tone = 'neutral',
  comparisonLead: _comparisonLead,
  priorDisplay,
  priorClassName,
  infoTip,
  className,
  motionDelayMs = 0,
  headerIcon: HeaderIcon = BarChart2,
  headerIconShellClassName = WORKSPACE_KPI_ICON_SHELL.neutral,
  onClick,
  selected = false,
  ariaLabel,
  priorMuted: _priorMuted,
  valueClassName,
  accent: _accent = 'blue',
  explain,
  trend,
  bars,
  barsMuteLast = false,
  progress,
  loading = false,
  density = 'default',
  size = 'default',
  embedded = false,
}: WorkspaceKpiStatisticCardProps) {
  const compact = density === 'compact';
  const tall = size === 'tall' && !compact;
  const [detailOpen, setDetailOpen] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const metricValue = uiMetricPlaceholder(valueDisplay);
  const animatedValue = useCountUpDisplay(metricValue);
  const showDelta = Boolean(deltaDisplay?.trim()) && !/^[-–—]$/.test(deltaDisplay!.trim());
  const handleClick = onClick ?? (explain ? () => setDetailOpen(true) : undefined);
  const interactive = typeof handleClick === 'function' && !loading;

  const lineValues = (trend ?? []).filter((v) => Number.isFinite(v));
  const showLine = lineValues.length >= 2;
  const barValues = bars?.filter((v) => Number.isFinite(v) && v >= 0);
  const showBars = !showLine && Boolean(barValues?.length);
  const meterValue =
    !showLine && !showBars && progress != null && Number.isFinite(progress)
      ? Math.min(100, Math.max(0, progress))
      : null;
  const showMeter = meterValue != null;
  const muteLastBar = barsMuteLast;
  const showChart = showLine || showBars || showMeter;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!interactive) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleClick?.();
    }
  };

  const minH = compact
    ? showChart
      ? 'min-h-[116px]'
      : 'min-h-[92px]'
    : tall
      ? 'min-h-[200px]'
      : showChart
        ? 'min-h-[148px]'
        : 'min-h-[132px]';
  const pad = compact
    ? showChart
      ? 'min-h-[116px] gap-1.5 p-3'
      : 'min-h-[92px] gap-1 p-3'
    : tall
      ? 'min-h-[200px] gap-3 p-4 sm:p-5'
      : 'min-h-[132px] gap-2 p-4';

  if (loading) {
    return (
      <motion.div
        initial={reduceMotion ? false : { opacity: 0.55, y: 10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{
          duration: 0.28,
          delay: reduceMotion ? 0 : motionDelayMs / 1000,
          ease: CHART_EASE,
        }}
        className={cn(
          'flex flex-col justify-between',
          pad,
          embedded ? 'bg-transparent' : KPI_TILE_SURFACE,
          className,
        )}
        aria-busy="true"
      >
        <div className="flex items-start justify-between">
          <span className="h-3.5 w-28 animate-pulse rounded bg-[color:var(--s4)]" />
          <span className={cn('animate-pulse rounded-xl bg-[color:var(--s4)]', tall ? 'size-10' : 'size-9')} />
        </div>
        <span className={cn('animate-pulse rounded-lg bg-[color:var(--s4)]', tall ? 'h-10 w-24' : 'h-9 w-20')} />
        <span className="h-3 w-28 animate-pulse rounded bg-[color:var(--s4)]" />
        {tall ? <span className="mt-1 h-14 w-full animate-pulse rounded-lg bg-[color:var(--s4)]" /> : null}
      </motion.div>
    );
  }

  return (
    <>
    <motion.article
      initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        type: 'spring',
        stiffness: 420,
        damping: 28,
        mass: 0.85,
        delay: reduceMotion ? 0 : motionDelayMs / 1000,
      }}
      whileHover={interactive ? { y: -2, transition: { duration: 0.18 } } : undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-pressed={interactive ? selected : undefined}
      aria-label={interactive ? (ariaLabel ?? `${title}: ${metricValue}. Open details`) : undefined}
      onClick={interactive ? handleClick : undefined}
      onKeyDown={interactive ? handleKeyDown : undefined}
      className={cn(
        'isolate flex h-full min-w-0 flex-col overflow-hidden [hyphens:none]',
        minH,
        embedded ? 'bg-transparent' : KPI_TILE_SURFACE,
        !embedded && 'hover:border-[color:rgba(16,24,40,0.16)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)]',
        !embedded &&
          'dark:hover:border-[color:rgba(255,255,255,0.18)] dark:hover:shadow-[0_4px_18px_rgba(0,0,0,0.35)]',
        '[contain:layout]',
        interactive && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--bg)]',
        selected && 'border-[color:var(--t3)] shadow-[0_4px_18px_rgba(0,0,0,0.12)] dark:border-[color:var(--t3)] dark:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
        className,
      )}
    >
      <div className={cn('flex h-full min-w-0 flex-col justify-between', pad)}>
        <div className={cn('flex items-start justify-between', compact ? 'gap-2' : 'gap-3')}>
          <h3
            className={cn(
              'flex min-w-0 flex-1 items-center gap-1 font-medium leading-snug tracking-normal text-[color:var(--t1)] [hyphens:none]',
              compact ? 'text-sn-xs line-clamp-2' : 'text-sn-sm',
            )}
          >
            <span className="min-w-0 truncate">{title}</span>
            {infoTip ? <KpiInfoTip title={title} meaning={infoTip} /> : null}
            {!infoTip && explain ? <KpiInfoTip title={title} meaning={explain.meaning} /> : null}
          </h3>
          <div
            className={cn(
              'flex shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
              compact ? 'size-8' : tall ? 'size-10' : 'size-9',
              headerIconShellClassName,
            )}
            aria-hidden
          >
            <HeaderIcon className={compact ? 'size-4' : tall ? 'size-5' : 'size-[18px]'} strokeWidth={2} />
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
          <span
            className={cn(
              'min-w-0 max-w-full overflow-x-hidden overflow-y-visible text-ellipsis whitespace-nowrap py-0.5 font-semibold leading-[1.2] tracking-[-0.02em]',
              'text-[color:var(--t1)] [font-variant-numeric:tabular-nums] [hyphens:none]',
              compact
                ? 'text-[clamp(1.35rem,2.2vw,1.65rem)]'
                : tall
                  ? 'text-[clamp(1.85rem,3.4vw,2.35rem)]'
                  : 'text-[clamp(1.65rem,3vw,2rem)]',
              valueClassName,
            )}
          >
            {animatedValue}
          </span>
          {showDelta ? <DeltaPill tone={tone} deltaDisplay={deltaDisplay!} /> : null}
        </div>

        {priorDisplay ? (
          <p
            className={cn(
              'truncate text-sn-xs leading-snug tracking-normal text-[color:var(--t3)] [font-variant-numeric:tabular-nums] [hyphens:none]',
              priorClassName,
            )}
          >
            {priorDisplay}
          </p>
        ) : null}

        {showChart ? (
          <div className={cn('mt-auto w-full pt-1.5', tall && 'pt-2')}>
            {showLine ? (
              <KpiLineChart
                values={lineValues}
                tone={tone}
                delayMs={motionDelayMs}
                reduceMotion={reduceMotion}
                tall={tall}
              />
            ) : showBars ? (
              <KpiBarChart
                values={barValues!}
                tone={tone}
                delayMs={motionDelayMs}
                reduceMotion={reduceMotion}
                tall={tall}
                muteLast={muteLastBar}
              />
            ) : (
              <KpiMeter
                value={meterValue!}
                tone={tone}
                delayMs={motionDelayMs}
                reduceMotion={reduceMotion}
              />
            )}
          </div>
        ) : null}
      </div>
    </motion.article>
    {explain && !onClick ? (
      <MetricDetailPanel
        open={detailOpen}
        onOpenChange={setDetailOpen}
        title={title}
        value={metricValue}
        deltaDisplay={showDelta ? deltaDisplay : undefined}
        tone={tone}
        explain={explain}
      />
    ) : null}
    </>
  );
}
