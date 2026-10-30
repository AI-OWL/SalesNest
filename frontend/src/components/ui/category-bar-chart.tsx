'use client';

import * as React from 'react';
import { Info } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export type CategoryBarSegment = {
  /** Share of the bar, 0–100. */
  width: number;
  /** Tailwind background class, e.g. `bg-blue-500`. */
  color: string;
  label: string;
  /** Optional absolute count shown in the tooltip. */
  count?: number;
};

export type CategoryBarChartProps = {
  title: string;
  titleTooltip?: string;
  /** Primary metric (e.g. average score). */
  value: React.ReactNode;
  /** Shown next to the value — delta, session count, etc. */
  valueMeta?: React.ReactNode;
  rangeStartLabel?: string;
  rangeEndLabel?: string;
  segments: CategoryBarSegment[];
  footer?: React.ReactNode;
  /** Right-side control (period select, person picker). */
  headerAction?: React.ReactNode;
  emptyMessage?: string;
  className?: string;
} & Omit<React.ComponentProps<'div'>, 'title'>;

export function CategoryBarChart({
  title,
  titleTooltip,
  value,
  valueMeta,
  rangeStartLabel,
  rangeEndLabel,
  segments,
  footer,
  headerAction,
  emptyMessage = 'No data for this period yet.',
  className,
  ...props
}: CategoryBarChartProps) {
  const visible = segments.filter((s) => s.width > 0);

  return (
    <Card
      className={cn(
        'flex h-full w-full flex-col gap-0 p-5 shadow-none ring-1 ring-[color:var(--line)]',
        className,
      )}
      {...props}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 p-0">
        <div className="flex min-w-0 flex-row items-center gap-1">
          <CardTitle className="text-base font-medium text-muted-foreground">{title}</CardTitle>
          {titleTooltip ? (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex size-5 shrink-0 items-center justify-center text-muted-foreground/50 hover:text-muted-foreground"
                    aria-label={`About ${title}`}
                  >
                    <Info className="size-4" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-[220px] px-2.5 py-1.5">
                  <p className="text-xs leading-snug">{titleTooltip}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}
        </div>
        {headerAction ? <div className="shrink-0">{headerAction}</div> : null}
      </CardHeader>

      <CardContent className="mt-4 flex flex-1 flex-col gap-4 p-0">
        <div className="flex flex-wrap items-end gap-3">
          <span className="text-3xl font-medium leading-none tracking-tight tabular-nums text-foreground">
            {value}
          </span>
          {valueMeta}
        </div>

        {(rangeStartLabel || rangeEndLabel) && (
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-normal text-muted-foreground">{rangeStartLabel}</p>
            <p className="text-sm font-normal text-muted-foreground">{rangeEndLabel}</p>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="flex min-h-[96px] flex-1 items-center rounded-2xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-5 py-5">
            <p className="text-sm leading-relaxed text-[color:var(--t3)]">{emptyMessage}</p>
          </div>
        ) : (
          <TooltipProvider delayDuration={0}>
            <div className="flex gap-1">
              {visible.map((item) => (
                <Tooltip key={item.label}>
                  <TooltipTrigger asChild>
                    <div
                      className="h-[42px] min-w-[4px] rounded-sm transition-all"
                      style={{ width: `${Math.max(item.width, 2)}%` }}
                    >
                      <div className={cn('h-full rounded-sm', item.color)} />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent sideOffset={4}>
                    <p className="text-xs text-muted-foreground">
                      {item.label}
                      {item.count != null ? ` · ${item.count}` : ''}
                      {' · '}
                      <span className="font-medium tracking-[-0.006em] text-foreground">
                        {Math.round(item.width)}%
                      </span>
                    </p>
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </TooltipProvider>
        )}

        {footer ? (
          <>
            <Separator />
            <div className="text-xs leading-relaxed text-muted-foreground">{footer}</div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Demo-compatible export with sample channel data. */
export function Component({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <CategoryBarChart
      className={className}
      title="Sales Channels"
      titleTooltip="Compare performance across channels."
      value={246}
      valueMeta={
        <p className="text-sm text-green-500 dark:text-green-600">
          +2.1% <span className="text-muted-foreground">from last week</span>
        </p>
      }
      rangeStartLabel="This week"
      rangeEndLabel="Now"
      segments={[
        { width: 29.41, color: 'bg-blue-500', label: 'Online' },
        { width: 19.61, color: 'bg-cyan-500', label: 'Retail' },
        { width: 16.34, color: 'bg-indigo-500', label: 'Wholesale' },
        { width: 13.07, color: 'bg-orange-500', label: 'Affiliate' },
        { width: 9.8, color: 'bg-amber-500', label: 'Direct' },
        { width: 6.53, color: 'bg-emerald-500', label: 'Partners' },
        { width: 5.23, color: 'bg-emerald-300', label: 'Other' },
      ]}
      footer="Distribution of volume across channels for this period."
      {...props}
    />
  );
}

export default Component;
