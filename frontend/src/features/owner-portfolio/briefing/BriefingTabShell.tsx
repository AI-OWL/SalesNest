'use client';

import type { ReactNode } from 'react';
import { OWNER_TABLE_SHELL_CLASS } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { cn } from '@/lib/utils';

/** List/table panel only — filters belong in `BriefingFiltersBar` above this shell. */
export function BriefingTabShell({
  title,
  subtitle,
  showHeader = false,
  children,
  className,
  contentClassName,
}: {
  title?: string;
  subtitle?: string;
  showHeader?: boolean;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <section className={cn(OWNER_TABLE_SHELL_CLASS, 'flex min-w-0 flex-col', className)}>
      {showHeader && title ? (
        <header className="border-b border-[color:var(--line2)] px-4 py-3.5 sm:px-5">
          <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{subtitle}</p>
          ) : null}
        </header>
      ) : null}
      <div className={cn('min-h-0 flex-1', contentClassName)}>{children}</div>
    </section>
  );
}

/** Filter row(s) sit above the table shell, not inside it. */
export function BriefingFiltersBar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-2',
        className,
      )}
    >
      {children}
    </div>
  );
}