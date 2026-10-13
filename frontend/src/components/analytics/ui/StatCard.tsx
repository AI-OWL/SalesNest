'use client';

import type { LucideIcon } from 'lucide-react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CountUp } from '@/components/analytics/ui/CountUp';
import { SparklineChart } from '@/components/analytics/ui/SparklineChart';
import {
  ANALYTICS_CARD,
  ANALYTICS_CARD_HOVER,
  ANALYTICS_SECONDARY,
} from '@/components/analytics/ui/motion';

export type StatTone = 'default' | 'watch' | 'risk';

/** Shared card height so one- and two-line subtitles still match. */
export const STAT_CARD_MIN_H = 'min-h-[140px]';
/** Fixed slot for the optional bottom visual (sparkline or progress bar). */
export const STAT_CARD_VISUAL_H = 'h-9';

function zeroHelper(value: string, hint?: string) {
  const bare = value.trim();
  if (hint && hint.trim()) return hint;
  if (bare === '0' || bare === '0%' || bare === 'None') return 'none yet';
  if (/^0\s*\/\s*\d+/.test(bare)) return 'none started yet';
  return hint;
}

export function StatCard({
  title,
  value,
  hint,
  delta,
  deltaSuffix = '',
  invertDelta = false,
  spark,
  showSpark = false,
  progress,
  highlight = false,
  icon: Icon,
  tone = 'default',
  active = false,
  onClick,
  className,
}: {
  title: string;
  value: string;
  hint?: string;
  delta?: number | null;
  deltaSuffix?: string;
  invertDelta?: boolean;
  spark?: Array<number | null | undefined> | null;
  /** When true, draw the sparkline in the bottom slot. Missing series renders a hatched empty state. */
  showSpark?: boolean;
  /** 0–100. Draws a thin progress bar in the bottom slot. */
  progress?: number | null;
  /** Blue-tinted featured style. Same size as every other card. */
  highlight?: boolean;
  icon?: LucideIcon;
  tone?: StatTone;
  active?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const helper = zeroHelper(value, hint);
  const Comp = onClick ? 'button' : 'div';
  const up = (delta ?? 0) > 0;
  const good = delta == null || delta === 0 ? null : invertDelta ? !up : up;
  const pct = progress == null ? null : Math.max(0, Math.min(100, progress));

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      title={title}
      className={cn(
        ANALYTICS_CARD,
        ANALYTICS_CARD_HOVER,
        STAT_CARD_MIN_H,
        'flex h-full w-full min-w-0 flex-col overflow-hidden p-5 text-left',
        highlight &&
          'border-[color:color-mix(in_oklab,var(--blue)_32%,var(--line2))] bg-[linear-gradient(165deg,color-mix(in_oklab,var(--blue)_12%,var(--s1)),var(--s1)_62%)] shadow-[0_0_0_1px_color-mix(in_oklab,var(--blue)_14%,transparent)] dark:bg-[linear-gradient(165deg,color-mix(in_oklab,var(--blue)_20%,var(--s3)),var(--s3)_64%)]',
        onClick && 'cursor-pointer',
        active && 'border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line2))]',
        className,
      )}
    >
      <div className="flex h-8 items-start justify-between gap-3">
        <p
          className={cn(
            'min-w-0 truncate pt-1 text-sn-xs font-semibold uppercase tracking-[0.06em]',
            highlight ? 'text-[color:var(--blue)]' : 'text-[color:var(--t2)]',
          )}
        >
          {title}
        </p>
        {Icon ? (
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_24%,transparent)]">
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <CountUp
          value={value}
          className={cn(
            'min-w-0 truncate text-[1.65rem] font-semibold leading-tight tracking-[-0.04em]',
            tone === 'risk' && 'text-[color:var(--r)]',
            tone === 'watch' && 'text-[color:var(--a)]',
            tone === 'default' && 'text-[color:var(--t1)]',
          )}
        />
        {delta != null && !Number.isNaN(delta) ? (
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-0.5 text-sn-xs font-semibold tabular-nums',
              good == null && 'text-[color:var(--t2)]',
              good === true && 'text-[color:var(--g)]',
              good === false && 'text-[color:var(--r)]',
            )}
          >
            {delta === 0 ? null : up ? (
              <ArrowUp className="size-3" aria-hidden />
            ) : (
              <ArrowDown className="size-3" aria-hidden />
            )}
            {delta > 0 ? '+' : ''}
            {delta}
            {deltaSuffix}
          </span>
        ) : null}
      </div>

      <p
        className={cn(
          'mt-1.5 line-clamp-2 min-h-[2.5rem] text-sn-xs leading-[1.25rem]',
          ANALYTICS_SECONDARY,
        )}
      >
        {helper}
      </p>

      <div className={cn('mt-auto flex items-end pt-2', STAT_CARD_VISUAL_H)}>
        {pct != null ? (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--line2))]">
            <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${pct}%` }} />
          </div>
        ) : showSpark ? (
          <div className="w-full">
            <SparklineChart values={spark} />
          </div>
        ) : null}
      </div>
    </Comp>
  );
}
