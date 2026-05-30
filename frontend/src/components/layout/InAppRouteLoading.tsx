'use client';

import { AppShell } from '@/components/layout/AppShell';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

type InAppRouteLoadingProps = {
  label: string;
  /** Set when parent layout already mounts AppShell (e.g. `(workspace)/layout`). */
  embedded?: boolean;
};

/**
 * Route fallback for app-shell pages.
 * Use `embedded` under shared workspace layout to avoid mounting a second shell.
 */
export function InAppRouteLoading({ label, embedded = false }: InAppRouteLoadingProps) {
  const body = (
    <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <RouteMorphLoading label={label} variant="embedded" />
    </div>
  );

  if (embedded) return body;

  return <AppShell enterpriseFrame>{body}</AppShell>;
}
