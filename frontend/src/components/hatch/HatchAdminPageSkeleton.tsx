'use client';

import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { SnLoadingBar } from '@/components/ui/SalesNestSkeleton';
import { CommandCenterRouteSkeletonContent } from '@/components/ui/SalesNestSkeletonSections';

/**
 * Client-side admin loading — same top sweep + command-center blocks as dashboard route loading.
 */
export function HatchAdminPageSkeleton({ label = 'Loading dashboard' }: { label?: string }) {
  return (
    <HatchLeadLibraryPageChrome>
      <div aria-busy aria-label={label}>
        <SnLoadingBar />
        <CommandCenterRouteSkeletonContent />
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
