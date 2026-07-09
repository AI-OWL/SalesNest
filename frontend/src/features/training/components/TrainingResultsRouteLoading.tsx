'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** In-shell loader for /training/[sessionId]/results — parent `(shell)/layout` already provides AppShell + auth. */
export function TrainingResultsRouteLoading() {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]">
      <RouteMorphLoading label="Loading results" variant="embedded" />
    </div>
  );
}
