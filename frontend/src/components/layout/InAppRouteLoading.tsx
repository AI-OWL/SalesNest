'use client';

import { AppShell } from '@/components/layout/AppShell';
import { RepRouteSkeleton } from '@/components/layout/rep-route-skeletons';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';
import type { LoadingContext } from '@/lib/copy/loadingCopy';

type InAppRouteLoadingProps = {
  label: string;
  /** Set when parent layout already mounts AppShell (e.g. `(shell)/layout`). */
  embedded?: boolean;
  /** Layout placeholder for cold paint; drives top loader, no mid-page morph bar. */
  skeleton?: LoadingContext;
};

/**
 * Route fallback while NextTopLoader handles navigation feedback.
 * With `skeleton`: layout-shaped placeholder + top bar.
 * Without: embedded morph (top bar only).
 */
export function InAppRouteLoading({
  label,
  embedded = false,
  skeleton,
}: InAppRouteLoadingProps) {
  useAppTopLoader(Boolean(skeleton));

  const body = skeleton ? (
    <div aria-busy aria-label={label} className="min-h-0 flex-1">
      <RepRouteSkeleton variant={skeleton} />
    </div>
  ) : (
    <RouteMorphLoading label={label} variant="embedded" />
  );

  if (embedded) return body;

  return <AppShell enterpriseFrame>{body}</AppShell>;
}
