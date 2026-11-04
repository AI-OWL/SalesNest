'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Info, type LucideIcon } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { REP_OVERVIEW_CARD_TITLE } from '@/features/home/repHomePageChrome';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';

export type RepCardTone = keyof typeof WORKSPACE_KPI_ICON_SHELL;

/** Rep overview card — white surface, thin border, subtle shadow. */
export const REP_CARD_SURFACE = cn(
  'flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-[14px]',
  'border border-[color:var(--line2)] bg-[color:var(--s2)]',
  'shadow-[0_1px_2px_rgba(15,23,42,0.06),0_4px_16px_rgba(15,23,42,0.04)]',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s3)] dark:shadow-sm',
);

export const REP_CARD_INTERACTIVE = cn(
  'cursor-pointer transition-[border-color,box-shadow,transform] duration-200',
  'hover:-translate-y-px hover:border-[color:var(--bb)] hover:shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)]',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
);

/** Same ⓘ hover/focus tip as the admin overview card headers. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
            aria-label={label}
          >
            <Info className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[240px] px-2.5 py-1.5">
          <p className="text-xs leading-snug text-popover-foreground">{children}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/**
 * Rep overview card header — matches admin overview rhythm:
 * - Section blocks carry title + (i) with the subtitle; cards use `minimal` (title only, optional meta line).
 * - Standalone blocks use `info` (title + (i), no category icon).
 * - `icon` variant is for rare cases without section context (category glyph + title, no duplicate (i)).
 */
export function RepCardHeader({
  title,
  meta,
  info,
  icon: Icon,
  tone = 'blue',
  action,
  variant = 'minimal',
  dense = false,
}: {
  title: string;
  /** Visible secondary line (course name, session context) — not hidden in the tooltip. */
  meta?: ReactNode;
  /** Subtitle copy for the (i) tooltip — only on `info` variant. */
  info?: ReactNode;
  icon?: LucideIcon;
  tone?: RepCardTone;
  action?: ReactNode;
  variant?: 'minimal' | 'info' | 'icon';
  /** Tighter header for dense overview cards. */
  dense?: boolean;
}) {
  const resolved =
    variant === 'info' || (info && variant !== 'icon')
      ? 'info'
      : variant === 'icon' && Icon
        ? 'icon'
        : 'minimal';

  return (
    <header
      className={cn(
        'flex items-start justify-between gap-3 px-5 sm:px-6',
        dense ? 'pb-2.5 pt-4 sm:pt-4' : 'pb-4 pt-5 sm:pt-6',
      )}
    >
      <div className="min-w-0 flex-1">
        {resolved === 'icon' && Icon ? (
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                WORKSPACE_KPI_ICON_SHELL[tone],
              )}
              aria-hidden
            >
              <Icon className="size-[18px]" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h3 className={cn('truncate', REP_OVERVIEW_CARD_TITLE)}>{title}</h3>
              {meta ? <p className="mt-1 truncate text-sn-sm leading-snug text-[color:var(--t2)]">{meta}</p> : null}
            </div>
          </div>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-1">
              <h3 className={cn('truncate', REP_OVERVIEW_CARD_TITLE)}>{title}</h3>
              {resolved === 'info' && info ? <InfoTip label={`About ${title}`}>{info}</InfoTip> : null}
            </div>
            {meta ? <p className="mt-1 truncate text-sn-sm leading-snug text-[color:var(--t2)]">{meta}</p> : null}
          </>
        )}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function RepCardFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'mt-auto border-t border-[color:var(--line2)] px-5 py-3.5 sm:px-6',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function RepCardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      className="group inline-flex items-center gap-1 text-sn-sm font-semibold text-[color:var(--blue)] transition-opacity hover:opacity-80"
    >
      {children}
      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

export function RepRingGauge({
  value,
  size = 128,
  stroke = 10,
  color = 'var(--blue)',
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
}) {
  const pct = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          stroke="color-mix(in oklab, var(--t3) 22%, transparent)"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="transition-[stroke-dashoffset] duration-1000 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

export function RepProgressBar({ value, className, tone = 'blue' }: { value: number; className?: string; tone?: 'blue' | 'orange' }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className={cn(
        'h-3.5 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s4))]',
        className,
      )}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-700 ease-out',
          tone === 'orange'
            ? 'bg-gradient-to-r from-amber-400 to-orange-500'
            : 'bg-[color:var(--blue)]',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
