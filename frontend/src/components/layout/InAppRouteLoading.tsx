'use client';

import type { LoadingContext } from '@/lib/copy/loadingCopy';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';

type InAppRouteLoadingProps = {
  label?: string;
  /** Set when parent layout already mounts AppShell (e.g. `(shell)/layout`). */
  embedded?: boolean;
  /** Kept for call-site compatibility; shell transitions no longer use layout skeletons. */
  skeleton?: LoadingContext;
};

/**
 * In-shell route / Suspense fallback — top blue bar only (no center morph).
 * Always drives the top bar so page switches feel continuous.
 */
export function InAppRouteLoading({ label = 'Loading' }: InAppRouteLoadingProps) {
  useAppTopLoader(true);
  return <span className="sr-only">{label}</span>;
}
