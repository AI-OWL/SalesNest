'use client';

import { cn } from '@/lib/utils';
import { isOwnerRole } from '@/lib/auth/roles';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { DealershipSwitcher } from './DealershipSwitcher';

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
        className={cn(compact && 'min-w-0 w-full max-w-[14rem]')}
      />
    </div>
  );
}
