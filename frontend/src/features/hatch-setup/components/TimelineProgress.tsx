'use client';

import { Check, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TimelineStep {
  key: string;
  /** Full label (tooltip / accessibility) */
  label: string;
  /** Compact label for horizontal stepper — avoids truncation */
  shortLabel?: string;
  variant: 'success' | 'current' | 'pending';
}

export function TimelineProgress({ steps, className }: { steps: TimelineStep[]; className?: string }) {
  const display = (s: TimelineStep) => s.shortLabel?.trim() || s.label;

  return (
    <div className={cn('w-full', className)}>
      {/* Desktop / tablet: equal columns, no truncation */}
      <div
        className="hidden w-full gap-2 md:grid lg:gap-3"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((s) => (
          <div
            key={s.key}
            title={s.label}
            className={cn(
              'flex min-h-[5.25rem] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-3 text-center shadow-sm',
              s.variant === 'success' &&
                'border-emerald-200/90 bg-emerald-50 text-emerald-900 dark:border-emerald-800/40 dark:bg-emerald-950/35 dark:text-emerald-100',
              s.variant === 'current' &&
                'border-sky-400/50 bg-sky-500/[0.08] text-foreground ring-1 ring-sky-500/25 dark:border-sky-500/35 dark:bg-sky-950/40',
              s.variant === 'pending' && 'border-border bg-muted/30 text-muted-foreground',
            )}
          >
            {s.variant === 'success' ? (
              <Check className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden />
            ) : s.variant === 'current' ? (
              <ArrowRight className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" strokeWidth={2.5} aria-hidden />
            ) : (
              <span className="text-xs font-semibold tabular-nums opacity-60" aria-hidden>
                —
              </span>
            )}
            <span className="line-clamp-3 w-full text-balance text-[10px] font-semibold uppercase leading-snug tracking-wide">
              {display(s)}
            </span>
          </div>
        ))}
      </div>

      {/* Mobile: vertical list with full labels */}
      <div className="flex flex-col gap-0 md:hidden">
        {steps.map((s, i) => (
          <div key={s.key} className="flex gap-3">
            <div
              className={cn(
                'flex w-full flex-row items-center gap-3 rounded-lg border px-4 py-3 shadow-sm',
                s.variant === 'success' &&
                  'border-emerald-200/90 bg-emerald-50 text-emerald-900 dark:border-emerald-800/40 dark:bg-emerald-950/35 dark:text-emerald-100',
                s.variant === 'current' &&
                  'border-sky-400/50 bg-sky-500/[0.08] text-foreground dark:border-sky-500/35 dark:bg-sky-950/40',
                s.variant === 'pending' && 'border-border bg-card text-muted-foreground',
              )}
            >
              {s.variant === 'success' ? (
                <Check className="h-5 w-5 shrink-0" strokeWidth={2.5} aria-hidden />
              ) : s.variant === 'current' ? (
                <ArrowRight className="h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400" strokeWidth={2.5} aria-hidden />
              ) : (
                <span className="h-5 w-5 shrink-0 text-center text-xs" aria-hidden>
                  ○
                </span>
              )}
              <span className="text-left text-sm font-medium leading-snug">{s.label}</span>
            </div>
            {i < steps.length - 1 ? (
              <div className="ml-6 h-3 w-px bg-border" aria-hidden />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
