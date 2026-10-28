'use client';

import { CommandCenterRouteSkeletonContent } from '@/components/ui/SalesNestSkeletonSections';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';

/** In-shell dashboard cold paint: layout skeleton + top loader. */
export function HatchAdminPageSkeleton({ label = 'Loading dashboard' }: { label?: string }) {
  useAppTopLoader(true);
  return (
    <div
      aria-busy
      aria-label={label}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-[color:var(--bg)]"
    >
      <CommandCenterRouteSkeletonContent />
    </div>
  );
}
