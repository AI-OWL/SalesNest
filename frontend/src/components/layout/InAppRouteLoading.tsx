'use client';

import { AppShell } from '@/components/layout/AppShell';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import type { LoadingContext } from '@/lib/copy/loadingCopy';

type InAppRouteLoadingProps = {
  label: string;
  /** Set when parent layout already mounts AppShell (e.g. `(shell)/layout`). */
  embedded?: boolean;
  /** Kept for call-site compatibility; morph loading uses `label` instead of layout skeletons. */
  skeleton?: LoadingContext;
};

/**
 * Route fallback while NextTopLoader handles navigation feedback.
 * Embedded: top bar only (no mid-page dual loader).
 */
export function InAppRouteLoading({
  label,
  embedded = false,
}: InAppRouteLoadingProps) {
  const body = <RouteMorphLoading label={label} variant="embedded" />;

  if (embedded) return body;

  return <AppShell enterpriseFrame>{body}</AppShell>;
}
