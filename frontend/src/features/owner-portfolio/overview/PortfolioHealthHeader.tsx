'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { DealershipSwitcher } from '@/features/owner-portfolio/branch/DealershipSwitcher';
import { ownerPathShowsPortfolioAll } from '@/features/owner-portfolio/branch/ownerPath';
import type { PortfolioHealthTotals } from './portfolioHealthKpi';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { useAuthStore } from '@/store/authStore';
import { greetingWithName } from '@/lib/timeGreeting';
import { displayNameFromAuth } from '@/lib/utils/display';
import { cn } from '@/lib/utils';

function portfolioStatusLine(totals: PortfolioHealthTotals, groupName: string, branchName?: string | null) {
  const scope = branchName ?? groupName;
  const parts: string[] = [];
  if (totals.watch > 0) {
    parts.push(
      totals.watch === 1 ? '1 store is on watch' : `${totals.watch} stores are on watch`,
    );
  } else {
    parts.push('Nothing is on watch');
  }
  if (totals.onFire > 0) {
    parts.push(totals.onFire === 1 ? '1 store is on fire' : `${totals.onFire} stores are on fire`);
  } else {
    parts.push('Nothing is on fire');
  }
  const lead = parts.join('. ');
  const action =
    totals.watch > 0 || totals.onFire > 0
      ? 'Start with the one that needs you below.'
      : `Portfolio looks steady across ${scope}.`;
  return `${lead}. ${action}`;
}

export function PortfolioHealthHeader({
  totals,
  groupName,
  branchName,
  weakestStoreName,
  weakestHealth,
  weakestBand,
}: {
  totals: PortfolioHealthTotals;
  groupName: string;
  branchName?: string | null;
  weakestStoreName?: string | null;
  weakestHealth?: number | null;
  weakestBand?: string | null;
}) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const firstName = useMemo(
    () => displayNameFromAuth(user, profile).split(' ')[0] || 'there',
    [user, profile],
  );
  const greeting = useMemo(() => greetingWithName(firstName), [firstName]);
  const subtitle = portfolioStatusLine(totals, groupName, branchName);

  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <p className="text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
          Owner
        </p>
        <h1 className="mt-1 text-sn-2xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          {greeting}
        </h1>
        <p className="mt-1.5 text-sn-base leading-normal text-[color:var(--t2)]">{subtitle}</p>
        {weakestStoreName && weakestHealth != null && !branchName ? (
          <p className="mt-1 text-sn-sm text-[color:var(--t3)]">
            {weakestStoreName}
            {weakestBand === 'yellow' ? ' is in the yellow band' : weakestBand === 'red' ? ' is on fire' : ''}
            {weakestHealth != null ? ` at health ${weakestHealth}.` : '.'}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-row flex-nowrap items-center gap-2">
        <DealershipSwitcher
          placement="header"
          showPortfolioAll={ownerPathShowsPortfolioAll(pathname)}
        />
        <Link
          href="/owner/briefing"
          className={cn(
            SETTINGS_PRIMARY_BUTTON,
            'inline-flex h-10 shrink-0 items-center whitespace-nowrap px-4',
          )}
        >
          Open briefing
        </Link>
      </div>
    </header>
  );
}