'use client';

import { AppShell } from '@/components/layout/AppShell';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

type InAppRouteLoadingProps = {
  label: string;
};

/**
 * Route fallback for app-shell pages that still mount their shell at page level.
 * Keeps sidebar/chrome visible and limits loading feedback to the main content area.
 */
export function InAppRouteLoading({ label }: InAppRouteLoadingProps) {
  return (
    <AppShell enterpriseFrame>
      <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
        <RouteMorphLoading label={label} variant="embedded" />
      </div>
    </AppShell>
  );
}
