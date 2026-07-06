'use client';

import { AppShell } from '@/components/layout/AppShell';
import { RepRouteSkeleton } from '@/components/layout/rep-route-skeletons';
import { useAppTopLoader } from '@/hooks/useAppTopLoader';

type InAppRouteLoadingProps = {
  label: string;
  /** Set when parent layout already mounts AppShell (e.g. `(shell)/layout`). */
  embedded?: boolean;
  skeleton?: 'home' | 'analytics' | 'generic';
};

/**
 * Route fallback while NextTopLoader handles navigation feedback.
 * Shows a lightweight skeleton instead of an empty black pane.
 */
export function InAppRouteLoading({
  label,
  embedded = false,
  skeleton = 'generic',
}: InAppRouteLoadingProps) {
  useAppTopLoader(true);

  const body = (
    <div className="min-h-0 flex-1 bg-[color:var(--bg)]" aria-busy="true" aria-label={label}>
      <RepRouteSkeleton variant={skeleton === 'generic' ? 'generic' : skeleton} />
    </div>
  );

  if (embedded) return body;

  return <AppShell enterpriseFrame>{body}</AppShell>;
}
