'use client';

import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { CommandCenterRouteSkeletonContent } from '@/components/ui/SalesNestSkeletonSections';

/**
 * Client-side command center loading — mirrors route `loading.tsx` without the fixed top bar
 * (avoids duplicate bars when nested Suspense triggers).
 */
export function HatchAdminPageSkeleton({ label = 'Loading dashboard' }: { label?: string }) {
  return (
    <HatchLeadLibraryPageChrome>
      <div aria-busy aria-label={label}>
        <CommandCenterRouteSkeletonContent />
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
