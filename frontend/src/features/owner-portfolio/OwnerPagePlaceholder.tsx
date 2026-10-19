'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Building2, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { DealershipSwitcher } from '@/features/owner-portfolio/branch/DealershipSwitcher';
import {
  ownerPageFromPath,
  type OwnerPageChrome,
} from '@/features/owner-portfolio/ownerPageFromPath';

export type OwnerPagePlaceholderVariant = 'no_branches' | 'select_branch' | 'error';

type OwnerPagePlaceholderProps = {
  variant: OwnerPagePlaceholderVariant;
  /** Override path-based chrome (optional). */
  chrome?: Partial<OwnerPageChrome>;
  errorMessage?: string;
  className?: string;
  /** When false, hide the branch dropdown in the header (e.g. portfolio onboarding). */
  branchSwitcher?: boolean;
};

function promptCopy(
  variant: OwnerPagePlaceholderVariant,
  surfaceName: string,
  errorMessage?: string,
): { title: string; detail: string; icon: typeof Building2 } {
  switch (variant) {
    case 'no_branches':
      return {
        icon: Building2,
        title: 'Add a branch to see data here',
        detail: `Create your first store on the Branches page, then return to ${surfaceName}. You can onboard yourself or invite a branch admin.`,
      };
    case 'select_branch':
      return {
        icon: MapPin,
        title: `Select a branch to see ${surfaceName}`,
        detail:
          'This view is scoped to one rooftop. Choose a branch below, or open Branches to check one out.',
      };
    case 'error':
      return {
        icon: Building2,
        title: 'Could not load branches',
        detail: errorMessage ?? 'Refresh the page or try again in a moment.',
      };
  }
}

function PromptActions({ variant }: { variant: OwnerPagePlaceholderVariant }) {
  if (variant === 'no_branches') {
    return (
      <div className="flex flex-col items-center gap-3 sm:flex-row">
        <Link
          href="/owner/locations"
          className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center gap-2')}
        >
          <MapPin className="size-4" aria-hidden />
          Go to Branches
        </Link>
        <Link
          href="/owner"
          className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
        >
          Back to Portfolio Health
        </Link>
      </div>
    );
  }

  if (variant === 'select_branch') {
    return (
      <div className="flex w-full max-w-sm flex-col items-stretch gap-3">
        <DealershipSwitcher placement="inline" showPortfolioAll={false} />
        <Link
          href="/owner/locations"
          className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center justify-center gap-2')}
        >
          <MapPin className="size-4" aria-hidden />
          Go to Branches
        </Link>
      </div>
    );
  }

  if (variant === 'error') {
    return (
      <Link
        href="/owner/locations"
        className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center gap-2')}
      >
        <MapPin className="size-4" aria-hidden />
        Go to Branches
      </Link>
    );
  }

  return null;
}

function subtitleForVariant(variant: OwnerPagePlaceholderVariant, surfaceName: string): string {
  switch (variant) {
    case 'no_branches':
      return 'Add a branch to unlock charts, tables, and KPIs for this page.';
    case 'select_branch':
      return `Pick a rooftop to load ${surfaceName.toLowerCase()} for that store.`;
    case 'error':
      return 'Branch list could not be loaded.';
  }
}

/**
 * Owner page shell with a clear next step — add branch or select branch.
 * Loading is handled by the global route progress bar (no in-page spinners).
 */
export function OwnerPagePlaceholder({
  variant,
  chrome: chromeOverride,
  errorMessage,
  className,
  branchSwitcher = true,
}: OwnerPagePlaceholderProps) {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const fromPath = ownerPageFromPath(pathname, searchParams.get('section'));
  const chrome = { ...fromPath, ...chromeOverride };
  const { title, detail, icon } = promptCopy(variant, chrome.surfaceName, errorMessage);
  const Icon = icon;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, className)}>
      <OwnerPageHeader
        eyebrow={chrome.eyebrow}
        title={chrome.title}
        subtitle={subtitleForVariant(variant, chrome.surfaceName)}
        branchSwitcher={branchSwitcher && variant !== 'no_branches'}
      />
      <div className="mt-6">
        <PeoplePanel>
          <PeopleEmptyState
            icon={Icon}
            title={title}
            detail={detail}
            action={<PromptActions variant={variant} />}
          />
        </PeoplePanel>
      </div>
    </div>
  );
}

/** Inline panel for pages that already render their own header (e.g. Cost Analysis). */
export function OwnerSelectBranchPanel({
  tabName,
  className,
}: {
  tabName: string;
  className?: string;
}) {
  return (
    <PeoplePanel className={className}>
      <PeopleEmptyState
        icon={MapPin}
        title={`Select a branch to see ${tabName}`}
        detail="Choose a rooftop in the header, or open Branches to check one out. Data stays scoped to one store."
        action={
          <div className="flex w-full max-w-sm flex-col items-stretch gap-3">
            <DealershipSwitcher placement="inline" showPortfolioAll={false} />
            <Link
              href="/owner/locations"
              className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center justify-center gap-2')}
            >
              <MapPin className="size-4" aria-hidden />
              Go to Branches
            </Link>
          </div>
        }
      />
    </PeoplePanel>
  );
}
