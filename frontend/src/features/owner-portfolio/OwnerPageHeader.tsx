'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { DealershipSwitcher } from '@/features/owner-portfolio/branch/DealershipSwitcher';
import { ownerPathShowsPortfolioAll } from '@/features/owner-portfolio/branch/ownerPath';

/** Branches-page eyebrow: blue · uppercase · 11px. */
export const OWNER_PAGE_EYEBROW_CLASS =
  'text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]';

/** Branches-page h1 — Newsreader italic, same as dashboard greetings / sn-page-title. */
export const OWNER_PAGE_TITLE_CLASS =
  'sn-page-title mt-1 text-[color:var(--t1)]';

/** Branches-page supporting sentence. */
export const OWNER_PAGE_SUBTITLE_CLASS =
  'mt-2 text-sn-base leading-relaxed text-[color:var(--t2)]';

/** Optional meta line under the subtitle (counts, as-of). */
export const OWNER_PAGE_META_CLASS = 'mt-2 text-sn-sm text-[color:var(--t2)]';

export type OwnerPageHeaderProps = {
  /** Text after “Owner · ” — e.g. Stores, Executive Suite, Operations. */
  eyebrow: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Optional second line under subtitle (store counts, etc.). */
  meta?: ReactNode;
  /** Right-side actions (Invite, Export, switchers). */
  action?: ReactNode;
  /** Branch dropdown for owners (default on). */
  branchSwitcher?: boolean;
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
  branchSwitcher = true,
  className,
  titleClassName,
}: OwnerPageHeaderProps) {
  const role = useAuthRole();
  const pathname = usePathname();
  const showBranchSwitcher = branchSwitcher && isOwnerRole(role);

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
        {subtitle ? <p className={OWNER_PAGE_SUBTITLE_CLASS}>{subtitle}</p> : null}
        {meta ? <p className={OWNER_PAGE_META_CLASS}>{meta}</p> : null}
      </div>
      {showBranchSwitcher || action ? (
        <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
          {showBranchSwitcher ? (
            <DealershipSwitcher
              placement="header"
              showPortfolioAll={ownerPathShowsPortfolioAll(pathname)}
            />
          ) : null}
          {action ? <div className="w-full sm:w-auto">{action}</div> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Shared owner body: optional page KPIs, then section tabs, then the active tab. */
export function OwnerPageStack({
  kpis,
  tabs,
  tabBarClassName,
  children,
  className,
}: {
  kpis?: ReactNode;
  /** When omitted, children carry their own section chrome (e.g. tabs inside a card). */
  tabs?: ReactNode;
  /** Override tab row chrome (e.g. `border-0` to drop the divider). */
  tabBarClassName?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mt-5 space-y-5 sm:space-y-6', className)}>
      {kpis}
      {tabs ? (
        <div className={cn('border-b border-[color:var(--line2)]', tabBarClassName)}>{tabs}</div>
      ) : null}
      <div>{children}</div>
    </div>
  );
}
