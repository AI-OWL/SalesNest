'use client';

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Single full-page loader for /training/[sessionId]/results — avoid stacking route + Suspense + page loaders. */
export function TrainingResultsRouteLoading() {
  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
          <RouteMorphLoading label="Loading results" variant="embedded" />
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
