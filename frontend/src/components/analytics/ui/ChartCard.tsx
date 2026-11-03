'use client';

import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState } from '@/components/analytics/ui/EmptyState';
import { Skeleton } from '@/components/analytics/ui/Skeleton';
import { ANALYTICS_SECONDARY } from '@/components/analytics/ui/motion';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export function AnalyticsInfoTip({ title, meaning }: { title: string; meaning: string }) {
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

export function AnalyticsChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 shadow-[0_12px_32px_-18px_rgba(16,24,40,0.55)] dark:bg-[color:var(--s3)]">
      {label ? <p className={cn('text-sn-xs', ANALYTICS_SECONDARY)}>{label}</p> : null}
      <ul className="mt-1 space-y-1">
        {payload.map((item) => (
          <li key={String(item.name)} className="flex items-center gap-2 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
            <span className="size-1.5 rounded-full" style={{ background: item.color || 'var(--blue)' }} aria-hidden />
            <span className={cn('font-medium', ANALYTICS_SECONDARY)}>{item.name}</span>
            <span>{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChartCard({
  title,
  subtitle,
  info,
  children,
  loading = false,
  empty = false,
  emptyTitle = 'No data yet',
  emptyHint,
  error,
  onRetry,
  className,
  action,
}: {
  title: string;
  subtitle?: string;
  /** KPI-style (i) tooltip. Prefer this over a visible explaining subtitle. */
  info?: string;
  children?: ReactNode;
  loading?: boolean;
  empty?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
  error?: string | null;
  onRetry?: () => void;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 dark:border-[color:var(--line)] dark:bg-[color:var(--s3)] sm:p-6',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex min-w-0 items-center gap-1 text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            <span className="min-w-0 truncate">{title}</span>
            {info ? <AnalyticsInfoTip title={title} meaning={info} /> : null}
          </h3>
          {subtitle ? <p className={cn('mt-1 text-sn-sm leading-relaxed', ANALYTICS_SECONDARY)}>{subtitle}</p> : null}
        </div>
        {action}
      </div>
      <div className="mt-5 min-h-0 min-w-0 flex-1">
        {loading ? (
          <Skeleton className="h-[220px] w-full rounded-[12px]" />
        ) : error ? (
          <AnalyticsErrorCard message={error} onRetry={onRetry} />
        ) : empty ? (
          <ChartEmpty title={emptyTitle} hint={emptyHint} />
        ) : (
          children
        )}
      </div>
    </section>
  );
}

function ChartEmpty({ title, hint }: { title: string; hint?: string }) {
  return <EmptyState title={title} hint={hint} />;
}

export function AnalyticsErrorCard({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4 dark:bg-[color:var(--s3)] sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="min-w-0">
        <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Could not load this view</p>
        <p className={cn('mt-1 text-sn-sm leading-relaxed', ANALYTICS_SECONDARY)}>{message}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-9 shrink-0 items-center rounded-[10px] bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}
