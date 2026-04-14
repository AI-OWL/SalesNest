'use client';

import { type ReactNode } from 'react';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import { cn } from '@/lib/utils';

export type HatchPageHeaderProps = {
  title: string;
  description?: string;
  badge?: string;
  badgeClassName?: string;
  backHref?: string;
  backLabel?: string;
  /** `subtle` keeps focus on the page title (recommended for Hatch admin). */
  backTone?: 'primary' | 'subtle';
  actions?: ReactNode;
  className?: string;
};

/**
 * Page header aligned with Practice hub & Lead Library: back control, pill, title, subtitle.
 */
export function HatchPageHeader({
  title,
  description,
  badge,
  badgeClassName,
  backHref = '/home',
  backLabel = 'Back to dashboard',
  backTone = 'subtle',
  actions,
  className,
}: HatchPageHeaderProps) {
  return (
    <header
      className={cn(
        'mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:gap-6',
        className,
      )}
    >
      <TrainingFlowBackButton
        href={backHref}
        ariaLabel={backLabel}
        tone={backTone}
        className="sm:mt-1 shrink-0"
      />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {badge && (
            <span
              className={cn(
                'rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary',
                badgeClassName,
              )}
            >
              {badge}
            </span>
          )}
          <span className="text-[11px] font-medium tracking-wide text-[hsl(var(--app-text-muted))] dark:text-[hsl(var(--app-text-muted-dark))]">
            SalesNest · Hatch
          </span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
        {description && (
          <p className="max-w-3xl text-sm leading-relaxed text-[hsl(var(--app-text-muted))] dark:text-[hsl(var(--app-text-muted-dark))]">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
      )}
    </header>
  );
}
