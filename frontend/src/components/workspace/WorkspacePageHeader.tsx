'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type WorkspacePageHeaderProps = {
  roleLabel?: string;
  greeting: string;
  displayFirstName: string;
  company: string;
  industryLine?: string | null;
  /** Client context line — DNA %, new-hire course, module count. */
  contextLine?: string | null;
  /** Short supporting line under the greeting (rep overview). */
  subtitle?: string | null;
  /** Optional right-side actions (matches admin overview header rhythm). */
  actions?: ReactNode;
  className?: string;
};

/** Overview welcome — shared hierarchy with admin workspace header. */
export function WorkspacePageHeader({
  roleLabel = 'Rep',
  greeting,
  displayFirstName,
  company,
  subtitle,
  actions,
  className,
}: WorkspacePageHeaderProps) {
  const title =
    greeting.includes(',') || !displayFirstName
      ? greeting
      : `${greeting}, ${displayFirstName}`;

  return (
    <header
      className={cn(
        'flex w-full min-w-0 shrink-0 flex-wrap items-start justify-between gap-4 pt-6 antialiased',
        className,
      )}
    >
      <div className="min-w-0">
        {company.trim() ? (
          <p className="text-sn-sm font-medium text-[color:var(--t2)]">{company.trim()}</p>
        ) : null}
        {roleLabel ? (
          <p className="mt-1 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
            {roleLabel}
          </p>
        ) : null}
        <h1 className="mt-1 text-sn-2xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1.5 max-w-xl text-sn-base leading-normal text-[color:var(--t2)]">
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
