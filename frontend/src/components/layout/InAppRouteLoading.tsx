'use client';

import type { LoadingContext } from '@/lib/copy/loadingCopy';

type InAppRouteLoadingProps = {
  label?: string;
  /** Set when parent layout already mounts AppShell (e.g. `(shell)/layout`). */
  embedded?: boolean;
  /** Kept for call-site compatibility; shell transitions no longer use layout skeletons. */
  skeleton?: LoadingContext;
};

/**
 * In-shell route / Suspense fallback — empty main only.
 * NextTopLoader already covers route navigations; do not start a second bar here.
 */
export function InAppRouteLoading(_props: InAppRouteLoadingProps) {
  return null;
}
