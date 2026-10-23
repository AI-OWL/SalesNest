'use client';

import { useState, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';

import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

export const READINESS_CARD_SURFACE = cn(
  'rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-[0_1px_2px_rgba(0,0,0,0.04)]',
  'dark:border-[color:rgba(255,255,255,0.12)] dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
);

export type IconShellTone = keyof typeof WORKSPACE_KPI_ICON_SHELL;

/** Shared directional delta — status color only. */
export function TrendDelta({
  value,
  className,
  suffix = '%',
}: {
  value: number | null | undefined;
  className?: string;
  suffix?: string;
}) {
  if (value == null || !Number.isFinite(value)) {
    return <span className={cn('text-sn-xs text-[color:var(--t3)]', className)}>No change</span>;
  }
  if (value === 0) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-0.5 text-sn-xs tabular-nums text-[color:var(--t3)]',
          className,
        )}
      >
        <ArrowRight className="size-3" aria-hidden />
        0{suffix}
      </span>
    );
  }
  const up = value > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-sn-xs tabular-nums',
        up ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {Math.abs(value).toFixed(1)}
      {suffix}
    </span>
  );
}

export function SuiteQuietEmpty({ message }: { message: string }) {
  return (
    <div className="flex min-h-[5rem] flex-col items-center justify-center px-4 py-6 text-center">
      <p className="max-w-[16rem] text-sn-sm font-medium leading-snug text-[color:var(--t1)] [hyphens:none]">
        {message}
      </p>
    </div>
  );
}

export function SuiteCardShell({
  icon: Icon,
  title,
  subtitle,
  defaultOpen = false,
  children,
  hidden = false,
  iconTone = 'blue',
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  hidden?: boolean;
  iconTone?: IconShellTone;
}) {
  const [open, setOpen] = useState(defaultOpen);

  if (hidden) return null;

  return (
    <details
      className={cn('group', READINESS_CARD_SURFACE)}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span
          className={cn(
            'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
            WORKSPACE_KPI_ICON_SHELL[iconTone],
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sn-sm font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
            {title}
          </span>
          {subtitle ? (
            <span className="mt-0.5 block text-sn-xs leading-relaxed text-[color:var(--t3)]">
              {subtitle}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className="mt-1 size-4 shrink-0 text-[color:var(--t3)] transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="border-t border-[color:var(--line2)] px-4 py-4 sm:px-5">{children}</div>
    </details>
  );
}

export function StatusPill({ status }: { status: 'at_risk' | 'ramping' | 'on_track' }) {
  const map = {
    at_risk: {
      label: 'At risk',
      className: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
    },
    ramping: {
      label: 'Ramping',
      className: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
    },
    on_track: {
      label: 'On track',
      className: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    },
  } as const;
  const item = map[status];
  return (
    <span
      className={cn(
        'inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums',
        item.className,
      )}
    >
      {item.label}
    </span>
  );
}

export function HeatBand({ band }: { band: 'strong' | 'ok' | 'weak' | 'none' }) {
  const cls =
    band === 'strong'
      ? 'bg-emerald-500/35'
      : band === 'ok'
        ? 'bg-sky-500/25'
        : band === 'weak'
          ? 'bg-amber-500/30'
          : 'bg-[color:var(--line2)]';
  return <span className={cn('inline-block size-3 rounded-sm', cls)} title={band} />;
}
