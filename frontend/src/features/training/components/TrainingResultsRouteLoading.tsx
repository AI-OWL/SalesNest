'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** In-route loader for /training/[sessionId]/results (already inside AppShell). */
export function TrainingResultsRouteLoading() {
  return <RouteMorphLoading label="Loading results" variant="embedded" />;
}
