'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Learn / placement routes — simple morph spinner. */
export function HatchLearnPageSkeleton() {
  return (
    <div aria-busy aria-label="Loading training" className="flex min-h-0 flex-1 flex-col">
      <RouteMorphLoading label="Loading training" variant="embedded" />
    </div>
  );
}

/** Setup wizard — simple morph spinner. */
export function HatchSetupPageSkeleton() {
  return (
    <div aria-busy aria-label="Loading setup" className="flex min-h-0 flex-1 flex-col">
      <RouteMorphLoading label="Loading setup" variant="embedded" />
    </div>
  );
}
