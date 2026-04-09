'use client';

import { Fragment } from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TimelineStep {
  key: string;
  label: string;
  variant: 'success' | 'current' | 'pending';
}

export function TimelineProgress({ steps, className }: { steps: TimelineStep[]; className?: string }) {
  return (
    <div className={cn('w-full', className)}>
      {/* Desktop: horizontal */}
      <div className="hidden w-full items-stretch md:flex">
        {steps.map((s, i) => (
          <Fragment key={s.key}>
            <div
              className={cn(
                'flex h-20 min-w-0 flex-1 flex-col items-center justify-center rounded-lg border text-center shadow-sm',
                s.variant === 'success' &&
                  'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/30 dark:bg-emerald-950/20 dark:text-emerald-100',
                s.variant === 'current' &&
                  'border-primary/35 bg-primary/10 text-foreground dark:bg-primary/15',
                s.variant === 'pending' &&
                  'border-border bg-card text-muted-foreground dark:border-white/[0.08] dark:bg-[var(--sn-bg-elevated)]',
              )}
            >
              {s.variant === 'success' ? (
                <Check className="h-6 w-6" strokeWidth={2.5} />
              ) : s.variant === 'current' ? (
                <ArrowRight className="h-6 w-6" strokeWidth={2.5} />
              ) : (
                <span className="text-xs font-semibold tabular-nums opacity-70">—</span>
              )}
              <span className="mt-1 max-w-[120px] truncate px-1 text-[11px] font-medium uppercase tracking-wide">
                {s.label}
              </span>
            </div>
            {i < steps.length - 1 ? (
              <div className="flex min-w-[8px] max-w-12 flex-1 items-center px-1" aria-hidden>
                <div className="h-px w-full bg-border dark:bg-white/10" />
              </div>
            ) : null}
          </Fragment>
        ))}
      </div>
      {/* Mobile: vertical */}
      <div className="flex flex-col gap-0 md:hidden">
        {steps.map((s, i) => (
          <div key={s.key} className="flex gap-3">
            <div
              className={cn(
                'flex w-full flex-row items-center gap-3 rounded-lg border px-4 py-3 shadow-sm',
                s.variant === 'success' &&
                  'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/30 dark:bg-emerald-950/20 dark:text-emerald-100',
                s.variant === 'current' &&
                  'border-primary/30 bg-primary/10 text-foreground dark:bg-primary/15',
                s.variant === 'pending' && 'border-border bg-card text-muted-foreground',
              )}
            >
              {s.variant === 'success' ? (
                <Check className="h-5 w-5 shrink-0" strokeWidth={2.5} />
              ) : s.variant === 'current' ? (
                <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={2.5} />
              ) : (
                <span className="h-5 w-5 shrink-0 text-center text-xs">○</span>
              )}
              <span className="text-left text-sm font-medium">{s.label}</span>
            </div>
            {i < steps.length - 1 ? <div className="ml-6 h-4 w-px bg-border" aria-hidden /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
