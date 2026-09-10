'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { DealershipSwitcher } from './DealershipSwitcher';
import { useOwnerActiveBranch } from './useOwnerBranch';
import { ownerSurfaceLabel } from './ownerSurfaceLabel';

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
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const { hasBranches, hasSelection, isLoading } = useOwnerActiveBranch();
  const tabName = ownerSurfaceLabel(pathname, searchParams.get('section'));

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
            {hasBranches
              ? `Select a branch to see ${tabName} for that rooftop`
              : 'Add a branch to continue'}
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">
            {hasBranches
              ? 'This page stays locked to one rooftop. Portfolio Health and Branches remain available without a checkout.'
              : 'Create your first branch, then either run the admin onboarding yourself (document upload and Company DNA) or invite a branch admin to finish setup.'}
          </p>
        </div>
        {hasBranches ? (
          <div className="flex w-full flex-col gap-3">
            <DealershipSwitcher placement="inline" showPortfolioAll={false} />
            <Link
              href="/owner/locations"
              className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex w-fit items-center justify-center')}
            >
              Go to Branches
            </Link>
          </div>
        ) : (
          <DealershipSwitcher placement="inline" showPortfolioAll={false} />
        )}
      </div>
    </div>
  );
}
