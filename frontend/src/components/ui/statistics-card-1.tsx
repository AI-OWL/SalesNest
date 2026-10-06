'use client';

import type { KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowUp, BarChart2 } from 'lucide-react';
import type { AnalyticsAccent } from '@/components/analytics/analyticsAccent';
import { cn } from '@/lib/utils';
import { uiMetricPlaceholder } from '@/lib/ui/uiEmptyDash';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';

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
  /**
   * Lead-in for a period comparison ("Vs {comparisonLead}: …").
   * Pass empty/omit to show supporting copy only via priorDisplay — no "Vs" phrasing.
   */
  comparisonLead?: string;
  priorDisplay: string;
  priorClassName?: string;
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
  /** When true, supporting line uses quieter caption styling (e.g. category descriptions). */
  priorMuted?: boolean;
  /** Optional class for the large metric value (e.g. danger / warning / success tones). */
  valueClassName?: string;
  /** Tinted wash so neighboring cards stay distinct in light mode. */
  accent?: AnalyticsAccent;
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
      comparisonLead="last month"
      priorDisplay={lastMonthValue}
    />
  );
}

const KPI_TILE_SURFACE =
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]';

export function WorkspaceKpiStatisticCard({
  title,
  valueDisplay,
  deltaDisplay,
  tone = 'neutral',
  comparisonLead = '',
  priorDisplay,
  priorClassName,
  className,
  motionDelayMs: _motionDelayMs = 0,
  headerIcon: HeaderIcon = BarChart2,
  headerIconShellClassName: _headerIconShellClassName = WORKSPACE_KPI_ICON_SHELL.neutral,
  onClick,
  selected = false,
  ariaLabel,
  priorMuted = false,
  valueClassName: _valueClassName,
  accent: _accent = 'blue',
}: WorkspaceKpiStatisticCardProps) {
  const metricValue = uiMetricPlaceholder(valueDisplay);
  const showDelta = Boolean(deltaDisplay?.trim()) && !/^[-–—]$/.test(deltaDisplay!.trim());
  const interactive = typeof onClick === 'function';

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!interactive) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <motion.article
      initial={false}
      whileHover={interactive ? { y: -1 } : undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-pressed={interactive ? selected : undefined}
      aria-label={interactive ? (ariaLabel ?? title) : undefined}
      onClick={interactive ? onClick : undefined}
      onKeyDown={interactive ? handleKeyDown : undefined}
      className={cn(
        'isolate flex min-h-[156px] min-w-0 flex-col overflow-hidden [hyphens:none]',
        KPI_TILE_SURFACE,
        'hover:border-[color:rgba(16,24,40,0.16)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.08)]',
        'dark:hover:border-[color:rgba(255,255,255,0.18)] dark:hover:shadow-[0_4px_18px_rgba(0,0,0,0.35)]',
        '[contain:layout]',
        interactive && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--bg)]',
        selected && 'border-[color:var(--blue)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_45%,transparent),0_4px_18px_rgba(0,0,0,0.12)] dark:shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_45%,transparent),0_4px_18px_rgba(0,0,0,0.28)]',
        className,
      )}
    >
      <div className="flex min-h-[156px] min-w-0 flex-col justify-between gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 flex-1 text-sn-sm font-medium leading-snug tracking-normal text-[color:var(--t1)] [hyphens:none]">
            {title}
          </h3>
          <div
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
              WORKSPACE_KPI_ICON_SHELL.neutral,
            )}
            aria-hidden
          >
            <HeaderIcon className="size-[18px]" strokeWidth={2} />
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-baseline gap-2.5">
          <span
            className={cn(
              'min-w-0 max-w-full truncate text-[clamp(1.875rem,3.6vw,2.35rem)] font-semibold leading-[1.05] tracking-normal',
              'text-[color:var(--t1)] [font-variant-numeric:tabular-nums] [hyphens:none]',
            )}
          >
            {metricValue}
          </span>
          {showDelta ? <DeltaPill tone={tone} deltaDisplay={deltaDisplay!} /> : null}
        </div>

        <p className={cn('text-sn-xs leading-snug tracking-normal text-[color:var(--t2)] [hyphens:none]', priorClassName)}>
          {comparisonLead ? (
            <>
              <span className="font-medium">Vs {comparisonLead}:</span>{' '}
              <span className="font-semibold text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">{priorDisplay}</span>
            </>
          ) : (
            <span
              className={cn(
                '[font-variant-numeric:tabular-nums]',
                priorMuted
                  ? 'font-normal text-[color:var(--t2)]'
                  : 'font-semibold text-[color:var(--t1)]',
              )}
            >
              {priorDisplay}
            </span>
          )}
        </p>
      </div>
    </motion.article>
  );
}
