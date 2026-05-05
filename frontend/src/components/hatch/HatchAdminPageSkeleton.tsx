'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/**
 * In-shell loading: four-box morph (same as RouteMorphLoading elsewhere), not layout skeletons.
 */
export function HatchAdminPageSkeleton({ label = 'Loading dashboard' }: { label?: string }) {
  return (
    <div
      aria-busy
      aria-label={label}
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-[color:var(--bg)]"
    >
      <RouteMorphLoading label={label} variant="embedded" />
    </div>
  );
}
