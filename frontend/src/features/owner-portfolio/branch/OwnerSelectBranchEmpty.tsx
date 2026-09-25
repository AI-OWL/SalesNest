'use client';

import Link from 'next/link';
import { Building2 } from 'lucide-react';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { cn } from '@/lib/utils';

/**
 * Empty prompt when no branch is checked out. Do not render zeroed KPIs or empty tables.
 */
export function OwnerSelectBranchEmpty({
  tabName,
  className,
}: {
  tabName: string;
  className?: string;
}) {
  return (
    <PeoplePanel className={className}>
      <PeopleEmptyState
        icon={Building2}
        title={`Select a branch to see ${tabName} for that rooftop`}
        detail="Check out a branch so this view stays scoped to one store. Portfolio wide comparison stays behind Compare with other branches."
        action={
          <Link href="/owner/locations" className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex')}>
            Go to Branches
          </Link>
        }
      />
    </PeoplePanel>
  );
}
