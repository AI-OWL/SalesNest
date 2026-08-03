'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Full-page Hatch admin wait , top progress bar only (no skeleton flash). */
export function HatchAdminPageSkeleton({ label = 'Loading' }: { label?: string }) {
  return <RouteMorphLoading label={label} />;
}
