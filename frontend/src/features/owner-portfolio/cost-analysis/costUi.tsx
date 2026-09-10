'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { PR } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { cn } from '@/lib/utils';

/** Allowance meter: shows a filled bar when a limit exists, else an honest note. */
export function AllowanceMeter({
  label,
  usedLabel,
  pct,
  color,
  note,
}: {
  label: string;
  usedLabel: string;
  pct: number | null;
  color: string;
  note: string;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className={cn('text-[12.5px] font-semibold', PR.text)}>{label}</p>
        <p className={cn('text-[12.5px] font-semibold tabular-nums', PR.text)}>{usedLabel}</p>
      </div>
      <div className="mt-2 h-[8px] w-full overflow-hidden rounded-full bg-[color:var(--s4)]">
        {pct == null ? (
          <div
            className="h-full w-full opacity-40"
            style={{
              background:
                'repeating-linear-gradient(135deg, var(--line2) 0 6px, transparent 6px 12px)',
            }}
          />
        ) : (
          <div
            className="h-full rounded-full transition-[width] duration-500"
            style={{ width: `${Math.max(pct, 2)}%`, background: color }}
          />
        )}
      </div>
      <p className={cn('mt-1.5 text-[12px]', PR.faint)}>{note}</p>
    </div>
  );
}

/** Compact stat cell used inside inventory and breakdown grids. */
export function CostStatCell({
  icon: Icon,
  label,
  value,
  sub,
  accent = 'var(--blue)',
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-[11px] border px-4 py-3.5',
        PR.hairline,
        'bg-[color:color-mix(in_oklab,var(--t1)_3%,var(--s4))]',
      )}
    >
      <span
        className="flex size-8 items-center justify-center rounded-[9px]"
        style={{ background: `color-mix(in oklab, ${accent} 14%, transparent)`, color: accent }}
      >
        <Icon className="size-4 stroke-[1.7]" aria-hidden />
      </span>
      <p className={cn('mt-2.5 text-[21px] font-bold tabular-nums tracking-[-0.03em]', PR.text)}>
        {value}
      </p>
      <p className={cn('mt-0.5 text-[12.5px] font-medium', PR.dim)}>{label}</p>
      {sub ? <p className={cn('mt-0.5 text-[11.5px]', PR.faint)}>{sub}</p> : null}
    </div>
  );
}

/** Horizontal funnel/segment row with a proportional bar. */
export function CostBreakdownRow({
  label,
  value,
  pct,
  color,
}: {
  label: string;
  value: string;
  pct: number;
  color: string;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,116px)_1fr_auto] items-center gap-3">
      <p className={cn('truncate text-[12.5px]', PR.dim)}>{label}</p>
      <div className="h-[10px] overflow-hidden rounded-full bg-[color:var(--s4)]">
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${Math.max(pct, 1)}%`, background: color }}
        />
      </div>
      <p className={cn('text-right text-[12.5px] font-semibold tabular-nums', PR.text)}>{value}</p>
    </div>
  );
}

export function CostNotice({ children }: { children: ReactNode }) {
  return (
    <p
      className={cn(
        'rounded-[10px] border px-3.5 py-2.5 text-[12.5px] leading-relaxed',
        PR.hairline,
        'bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s4))]',
        PR.dim,
      )}
    >
      {children}
    </p>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === 'published' ? 'var(--g)' : status === 'archived' ? 'var(--t3)' : 'var(--a)';
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold capitalize"
      style={{
        background: `color-mix(in oklab, ${tone} 12%, transparent)`,
        color: tone,
      }}
    >
      <span className="size-1.5 rounded-full" style={{ background: tone }} aria-hidden />
      {status}
    </span>
  );
}
