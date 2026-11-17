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
        <div className="flex w-full shrink-0 flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          {showBranchSwitcher ? (
            <DealershipSwitcher
              placement="header"
              showPortfolioAll={ownerPathShowsPortfolioAll(pathname)}
            />
          ) : null}
          {action ? (
            <div className="flex h-10 w-full items-center sm:w-auto">{action}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export const OWNER_KPI_GLANCE_LABEL_CLASS =
  'text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]';

/** KPI row chrome matching Portfolio Health “at a glance”. */
export function OwnerKpiGlanceSection({
  label = 'At a glance',
  children,
  className,
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={label} className={cn('space-y-3', className)}>
      <p className={OWNER_KPI_GLANCE_LABEL_CLASS}>{label}</p>
      {children}
    </section>
  );
}

/** Shared owner body: optional page KPIs, then section tabs, then the active tab. */
export function OwnerPageStack({
  kpis,
  kpiSectionLabel = 'At a glance',
  tabs,
  tabBarClassName,
  embedded = false,
  /** Section tabs directly under the hub area title — before KPIs (admin-style). */
  tabsBeforeKpis = false,
  children,
  className,
}: {
  kpis?: ReactNode;
  /** Uppercase label above the KPI row (Portfolio Health pattern). */
  /** Set `false` to render KPIs without the “At a glance” wrapper (admin-style sections). */
  kpiSectionLabel?: string | false;
  /** When omitted, children carry their own section chrome (e.g. tabs inside a card). */
  tabs?: ReactNode;
  /** Override tab row chrome (e.g. `border-0` to drop the divider). */
  tabBarClassName?: string;
  /** Hub-embedded analytics — spacing and tab divider match `/analytics`. */
  embedded?: boolean;
  tabsBeforeKpis?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const tabRow = tabs ? (
    <div
      className={cn(
        embedded ? 'border-b border-[color:var(--line2)]' : 'border-0 pb-1',
        tabBarClassName,
      )}
    >
      {tabs}
    </div>
  ) : null;

  const kpiRow = kpis
    ? kpiSectionLabel === false
      ? kpis
      : (
        <OwnerKpiGlanceSection label={kpiSectionLabel ?? 'At a glance'}>{kpis}</OwnerKpiGlanceSection>
      )
    : null;

  return (
    <div
      className={cn(
        embedded ? 'mt-0 space-y-4 sm:space-y-5' : 'mt-5 space-y-5 sm:space-y-6',
        className,
      )}
    >
      {tabsBeforeKpis ? (
        <>
          {tabRow}
          {kpiRow}
        </>
      ) : (
        <>
          {kpiRow}
          {tabRow}
        </>
      )}
      <div>{children}</div>
    </div>
  );
}
