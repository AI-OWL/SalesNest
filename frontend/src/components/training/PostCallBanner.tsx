'use client';

import type { ReactNode } from 'react';
import { AlertCircle, Lightbulb, Loader2 } from 'lucide-react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';

export type PostCallBannerVariant = 'loading' | 'error' | 'insight';

type PostCallBannerProps = {
  variant: PostCallBannerVariant;
  title: string;
  description?: string;
  /** Extra copy below title row (coaching note, etc.). */
  body?: ReactNode;
  children?: ReactNode;
  className?: string;
};

export function PostCallBanner({
  variant,
  title,
  description,
  body,
  children,
  className,
}: PostCallBannerProps) {
  const accent =
    variant === 'error'
      ? 'border-t-[color:color-mix(in_oklab,var(--r)_45%,var(--line2))]'
      : 'border-t-[color:color-mix(in_oklab,var(--blue)_50%,var(--line2))]';

  const iconShell =
    variant === 'error'
      ? 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))]'
      : 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))]';

  const Icon =
    variant === 'loading' ? (
      <Loader2 className="size-4 animate-spin text-[color:var(--blue)]" aria-hidden />
    ) : variant === 'error' ? (
      <AlertCircle className="size-4 text-[color:var(--r)]" aria-hidden />
    ) : (
      <Lightbulb className="size-4 text-[color:var(--blue)]" aria-hidden />
    );

  return (
    <section
      className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden border-t-[3px]', accent, className)}
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'loading' ? 'polite' : undefined}
    >
      <div
        className={cn(
          'flex flex-col gap-3 bg-[color:var(--s1)] px-5 py-4 sm:px-6',
          children ? 'sm:flex-row sm:items-start sm:justify-between' : '',
        )}
      >
        <div className="flex min-w-0 gap-3">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-lg',
              iconShell,
            )}
          >
            {Icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{title}</p>
            {description ? (
              <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">{description}</p>
            ) : null}
            {body ? <div className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{body}</div> : null}
          </div>
        </div>
        {children ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pt-0.5">{children}</div>
        ) : null}
      </div>
    </section>
  );
}
