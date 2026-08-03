'use client';

import type { CSSProperties, KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { ArrowDown, ArrowUp, BarChart2 } from 'lucide-react';
import { cn } from '@/lib/utils';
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
  className?: string;
  /**
   * `flat` = Grafana-style analytics tiles (hairline border, no shadow / lift).
   * Default keeps the workspace elevated KPI surface.
   */
  variant?: 'default' | 'flat';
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
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none tabular-nums sm:text-[11.5px]',
        neutral && 'bg-white/[0.06] text-[color:var(--t2)] [font-variant-numeric:tabular-nums]',
        !neutral && up && 'bg-[color:color-mix(in_oklab\,var(--g)_18%\,transparent)] text-[color:var(--g)]',
        !neutral && !up && 'bg-[color:color-mix(in_oklab\,var(--r)_18%\,transparent)] text-[color:var(--r)]',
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
  const deltaDisplay = neutral ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)}%`;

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
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)] shadow-[0_2px_12px_rgba(0,0,0,0.22)]';

const KPI_TILE_SURFACE_FLAT =
  'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-none';

export function WorkspaceKpiStatisticCard({
  title,
  valueDisplay,
  deltaDisplay,
  tone = 'neutral',
  comparisonLead = '',
  priorDisplay,
  className,
  variant = 'default',
  motionDelayMs = 0,
  headerIcon: HeaderIcon = BarChart2,
  headerIconShellClassName = WORKSPACE_KPI_ICON_SHELL.neutral,
  onClick,
  selected = false,
  ariaLabel,
}: WorkspaceKpiStatisticCardProps) {
  const showDelta = Boolean(deltaDisplay?.trim());
  const interactive = typeof onClick === 'function';
  const flat = variant === 'flat';

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!interactive) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <article
      style={motionDelayMs ? ({ animationDelay: `${motionDelayMs}ms` } satisfies CSSProperties) : undefined}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-pressed={interactive ? selected : undefined}
      aria-label={interactive ? (ariaLabel ?? title) : undefined}
      onClick={interactive ? onClick : undefined}
      onKeyDown={interactive ? handleKeyDown : undefined}
      className={cn(
        'isolate flex min-w-0 flex-col overflow-hidden',
        flat ? 'min-h-[132px]' : 'min-h-[156px]',
        flat ? KPI_TILE_SURFACE_FLAT : KPI_TILE_SURFACE,
        'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:fill-mode-both motion-safe:duration-300',
        !flat &&
          'motion-safe:transition-[transform,box-shadow,border-color] motion-safe:duration-200 motion-safe:hover:-translate-y-px hover:border-[color:rgba(255,255,255,0.12)] hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
        flat && 'motion-safe:transition-colors motion-safe:duration-150 hover:bg-[color:var(--s3)]',
        '[contain:layout]',
        interactive && 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--bg)]',
        selected &&
          (flat
            ? 'border-[color:var(--blue)] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_35%,transparent)]'
            : 'border-[color:var(--blue)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_45%,transparent),0_4px_18px_rgba(0,0,0,0.28)]'),
        className,
      )}
    >
      <div className={cn('flex min-w-0 flex-col justify-between gap-3', flat ? 'min-h-[132px] p-4' : 'min-h-[156px] p-5')}>
        <div className="flex items-start justify-between gap-3">
          <h3
            className={cn(
              'min-w-0 flex-1 font-medium leading-snug tracking-[-0.02em]',
              flat ? 'text-[12px] text-[color:var(--t3)]' : 'text-[13px] text-[color:var(--t2)]',
            )}
          >
            {title}
          </h3>
          <div
            className={cn(
              'flex shrink-0 items-center justify-center ring-1 ring-inset',
              flat ? 'size-8 rounded-md' : 'size-9 rounded-xl',
              headerIconShellClassName,
            )}
            aria-hidden
          >
            <HeaderIcon className={flat ? 'size-4' : 'size-[18px]'} strokeWidth={2} />
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-baseline gap-2.5">
          <span
            className={cn(
              'min-w-0 max-w-full truncate text-[clamp(1.875rem,3.6vw,2.35rem)] font-semibold leading-[1.05] tracking-[-0.045em]',
              'text-[color:var(--t1)] [font-variant-numeric:tabular-nums]',
            )}
          >
            {valueDisplay}
          </span>
          {showDelta ? <DeltaPill tone={tone} deltaDisplay={deltaDisplay!} /> : null}
        </div>

        <p className="text-[12px] leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
          {comparisonLead ? (
            <>
              <span className="font-medium">Vs {comparisonLead}:</span>{' '}
              <span className="font-semibold text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">{priorDisplay}</span>
            </>
          ) : (
            <span className="font-semibold text-[color:var(--t1)] [font-variant-numeric:tabular-nums]">{priorDisplay}</span>
          )}
        </p>
      </div>
    </article>
  );
}
