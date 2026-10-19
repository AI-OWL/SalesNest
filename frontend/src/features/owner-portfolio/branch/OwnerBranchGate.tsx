'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { OwnerPagePlaceholder } from '@/features/owner-portfolio/OwnerPagePlaceholder';
import { useOwnerActiveBranch } from './useOwnerBranch';

/**
 * Blocks non-portfolio owner surfaces until a branch is explicitly selected.
 * Shows the real page chrome with a clear add-branch or select-branch prompt.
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
  const { hasBranches, hasSelection, isLoading, isError, error } = useOwnerActiveBranch();

  if (hasSelection) return <>{children}</>;
  if (isLoading) return null;
  if (isError) {
    return (
      <OwnerPagePlaceholder
        variant="error"
        className={className}
        errorMessage={(error as Error)?.message}
      />
    );
  }
  if (!hasBranches) {
    return <OwnerPagePlaceholder variant="no_branches" className={className} branchSwitcher={false} />;
  }

  return <OwnerPagePlaceholder variant="select_branch" className={className} />;
}
