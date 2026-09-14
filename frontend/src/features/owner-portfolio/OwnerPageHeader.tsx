'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Branches-page eyebrow: blue · uppercase · 11px. */
export const OWNER_PAGE_EYEBROW_CLASS =
  'text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]';

/** Branches-page h1. */
export const OWNER_PAGE_TITLE_CLASS =
  'mt-1 text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--t1)]';

/** Branches-page supporting sentence. */
export const OWNER_PAGE_SUBTITLE_CLASS =
  'mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]';

/** Optional meta line under the subtitle (counts, as-of). */
export const OWNER_PAGE_META_CLASS = 'mt-2 text-[13px] text-[color:var(--t2)]';

export type OwnerPageHeaderProps = {
  /** Text after “Owner · ” — e.g. Stores, Executive Suite, Operations. */
  eyebrow: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Optional second line under subtitle (store counts, etc.). */
  meta?: ReactNode;
  /** Right-side actions (Invite, Export, switchers). */
  action?: ReactNode;
  className?: string;
  titleClassName?: string;
};

/**
 * Page title stack matching Branches (`OwnerStoreCatalog`):
 * blue eyebrow → 28px bold h1 → 14px relaxed subtitle.
 */
export function OwnerPageHeader({
  eyebrow,
  title,
  subtitle,
  meta,
  action,
  className,
  titleClassName,
}: OwnerPageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0 max-w-2xl">
        <p className={OWNER_PAGE_EYEBROW_CLASS}>
          Owner · {eyebrow}
        </p>
        <h1 className={cn(OWNER_PAGE_TITLE_CLASS, titleClassName)}>{title}</h1>
        {subtitle != null && subtitle !== '' ? (
          <p className={OWNER_PAGE_SUBTITLE_CLASS}>{subtitle}</p>
        ) : null}
        {meta != null && meta !== '' ? (
          <p className={OWNER_PAGE_META_CLASS}>{meta}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/** Shared owner body: optional page KPIs, then section tabs, then the active tab. */
export function OwnerPageStack({
  kpis,
  tabs,
  children,
  className,
}: {
  kpis?: ReactNode;
  tabs: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mt-5 space-y-5 sm:space-y-6', className)}>
      {kpis}
      <div className="border-b border-[color:var(--line2)]">{tabs}</div>
      <div>{children}</div>
    </div>
  );
}
