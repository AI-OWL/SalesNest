'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** In-route loader for /training/[sessionId]/results , top bar only (no center morph). */
export function TrainingResultsRouteLoading() {
  return <RouteMorphLoading label="Loading results" variant="embedded" />;
}
