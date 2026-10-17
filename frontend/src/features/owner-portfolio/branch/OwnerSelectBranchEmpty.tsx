'use client';

import { OwnerSelectBranchPanel } from '@/features/owner-portfolio/OwnerPagePlaceholder';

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
  return <OwnerSelectBranchPanel tabName={tabName} className={className} />;
}
