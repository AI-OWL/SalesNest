'use client';

import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/**
 * Client-side admin loading — same top sweep + command-center blocks as dashboard route loading.
 */
export function HatchAdminPageSkeleton({ label = 'Loading dashboard' }: { label?: string }) {
  return (
    <HatchLeadLibraryPageChrome>
      <div aria-busy aria-label={label}>
        <RouteMorphLoading label={label} />
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
