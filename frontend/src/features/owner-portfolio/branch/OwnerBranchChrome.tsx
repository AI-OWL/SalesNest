'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { DealershipSwitcher } from './DealershipSwitcher';
import { ownerPathShowsPortfolioAll } from './ownerPath';

/**
 * Top-right branch control for owner chrome (desktop content header + compact mobile).
 */
export function OwnerBranchChrome({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const role = useAuthRole();
  const pathname = usePathname();
  if (!isOwnerRole(role)) return null;

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-end',
        compact ? 'min-w-0 max-w-[min(52vw,14rem)]' : 'w-full',
        className,
      )}
      data-tour-id="owner-branch-chrome"
    >
      <DealershipSwitcher
        placement="header"
        showPortfolioAll={ownerPathShowsPortfolioAll(pathname)}
        className={cn(compact && 'min-w-0 w-full max-w-[14rem]')}
      />
    </div>
  );
}
