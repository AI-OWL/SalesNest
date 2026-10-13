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
  /** When true, reserve a sparkline row. Missing series renders a hatched empty state. */
  showSpark?: boolean;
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

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        ANALYTICS_CARD,
        ANALYTICS_CARD_HOVER,
        'flex h-full min-h-[156px] min-w-0 flex-col gap-3 p-5 text-left',
        onClick && 'cursor-pointer',
        active && 'border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line2))]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">{title}</p>
        {Icon ? (
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_24%,transparent)]">
            <Icon className="size-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <CountUp
        value={value}
        className={cn(
          'text-[1.65rem] font-semibold leading-none tracking-[-0.04em]',
          tone === 'risk' && 'text-[color:var(--r)]',
          tone === 'watch' && 'text-[color:var(--a)]',
          tone === 'default' && 'text-[color:var(--t1)]',
        )}
      />
      <div className="mt-auto space-y-2">
        <div className="flex items-center justify-between gap-2">
          {helper ? <p className={cn('min-w-0 text-sn-xs leading-relaxed', ANALYTICS_SECONDARY)}>{helper}</p> : <span />}
          {delta != null && !Number.isNaN(delta) ? (
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-0.5 text-sn-xs font-semibold tabular-nums',
                good == null && 'text-[color:var(--t2)]',
                good === true && 'text-[color:var(--g)]',
                good === false && 'text-[color:var(--r)]',
              )}
            >
              {delta === 0 ? null : up ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />}
              {delta > 0 ? '+' : ''}
              {delta}
              {deltaSuffix}
            </span>
          ) : null}
        </div>
        {showSpark ? <SparklineChart values={spark} /> : null}
      </div>
    </Comp>
  );
}
