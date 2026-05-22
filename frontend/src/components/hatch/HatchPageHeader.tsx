'use client';

import { type ReactNode } from 'react';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import { cn } from '@/lib/utils';

export type HatchPageHeaderProps = {
  title: string;
  description?: string;
  badge?: string;
  /** Optional icon inside the badge pill (e.g. Sparkles). */
  badgeIcon?: ReactNode;
  badgeClassName?: string;
  /**
   * Explicit href for the back button. Omit on top-level sidebar pages (no back button shown).
   * Pass `'back'` as a special value to use browser history (router.back()).
   */
  backHref?: string;
  /** Callback for the back button. Use instead of backHref when you need programmatic control. */
  onBack?: () => void;
  backLabel?: string;
  /** `subtle` keeps focus on the page title (recommended for Hatch admin). */
  backTone?: 'primary' | 'subtle';
  actions?: ReactNode;
  className?: string;
};

/**
 * Page header aligned with Lead Library: back control, title + pill on one line, subtitle.
 * Back button only renders when `backHref` or `onBack` is explicitly provided.
 */
export function HatchPageHeader({
  title,
  description,
  badge,
  badgeIcon,
  badgeClassName,
  backHref,
  onBack,
  backLabel = 'Back',
  backTone = 'subtle',
  actions,
  className,
}: HatchPageHeaderProps) {
  const showBack = backHref !== undefined || onBack !== undefined;
  return (
    <header
      className={cn(
        'mb-6 flex flex-col gap-4 lg:mb-8 lg:flex-row lg:items-start lg:justify-between',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-4">
        {showBack ? (
          <TrainingFlowBackButton
            {...(backHref ? { href: backHref } : { onBack: onBack! })}
            ariaLabel={backLabel}
            tone={backTone}
            className="shrink-0 sm:mt-1"
          />
        ) : null}
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="sn-page-title text-foreground">{title}</h1>
            {badge ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary',
                  badgeClassName,
                )}
              >
                {badgeIcon}
                {badge}
              </span>
            ) : null}
          </div>
          {description ? (
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">{actions}</div>
      ) : null}
    </header>
  );
}
