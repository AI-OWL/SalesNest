'use client';

import { Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { DealershipSwitcher } from './DealershipSwitcher';
import { useOwnerActiveBranch } from './useOwnerBranch';

/**
 * Blocks non-portfolio owner surfaces until a branch is explicitly selected.
 */
export function OwnerBranchGate({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { hasBranches, hasSelection, isLoading } = useOwnerActiveBranch();

  if (isLoading) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, className)}>
        <div className="h-9 w-48 animate-pulse rounded-xl bg-[color:var(--s3)]" />
        <div className="mt-4 h-28 animate-pulse rounded-2xl bg-[color:var(--s3)]" />
      </div>
    );
  }

  if (hasSelection) return <>{children}</>;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, className)}>
      <div
        className={cn(
          ENTERPRISE_SURFACE_PANEL,
          'mx-auto flex max-w-lg flex-col items-start gap-4 p-6 sm:p-8',
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-[12px] bg-[color:var(--bt)] text-[color:var(--blue)]">
          <Building2 className="size-5" aria-hidden />
        </span>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Branch required
          </p>
          <h2 className="mt-1 text-[22px] font-bold tracking-[-0.03em] text-[color:var(--t1)]">
            {hasBranches ? 'Select a branch to continue' : 'Add a branch to continue'}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">
            {hasBranches
              ? 'Portfolio Overview works across every rooftop. Other owner pages and store tools need one branch selected so data, DNA, and invites stay scoped correctly.'
              : 'Create your first branch, then either run the admin onboarding yourself (document upload and Company DNA) or invite a branch admin to finish setup.'}
          </p>
        </div>
        <DealershipSwitcher placement="inline" showPortfolioAll={false} />
      </div>
    </div>
  );
}
