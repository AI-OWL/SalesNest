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
  actions,
  className,
}: HatchPageHeaderProps) {
  return (
    <header
      className={cn(
        'mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5',
        className,
      )}
    >
      <TrainingFlowBackButton href={backHref} ariaLabel={backLabel} className="sm:mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {badge && (
            <span
              className={cn(
                'rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary',
                badgeClassName,
              )}
            >
              {badge}
            </span>
          )}
          <span className="text-[11px] text-muted-foreground">SalesNest · Hatch</span>
        </div>
        <h1 className="text-3xl font-black tracking-tight text-foreground sm:text-4xl">{title}</h1>
        {description && (
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
      )}
    </header>
  );
}
