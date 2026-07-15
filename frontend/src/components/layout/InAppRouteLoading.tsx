'use client';

import { AppShell } from '@/components/layout/AppShell';
import { RepLoadingBanner } from '@/components/layout/RepLoadingBanner';
import { RepRouteSkeleton } from '@/components/layout/rep-route-skeletons';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';
import type { LoadingContext } from '@/lib/copy/loadingCopy';
import { cn } from '@/lib/utils';

type InAppRouteLoadingProps = {
  label: string;
  /** Set when parent layout already mounts AppShell (e.g. `(shell)/layout`). */
  embedded?: boolean;
  skeleton?: LoadingContext;
};

/**
 * Route fallback while NextTopLoader handles navigation feedback.
 * Shows a structured skeleton with shimmer and a friendly status banner.
 */
export function InAppRouteLoading({
  label,
  embedded = false,
  skeleton = 'generic',
}: InAppRouteLoadingProps) {
  useAppTopLoader(true);

  const body = (
    <div
      className={cn(
        'min-h-0 flex-1 bg-[color:var(--bg)]',
        embedded ? 'px-6 py-6 sm:px-10 sm:py-7' : 'px-6 py-10',
      )}
      aria-busy="true"
      aria-label={label}
    >
      <RepLoadingBanner context={skeleton} label={label} />
      <div className="mt-6">
        <RepRouteSkeleton variant={skeleton} />
      </div>
    </div>
  );

  if (embedded) return body;

  return <AppShell enterpriseFrame>{body}</AppShell>;
}
