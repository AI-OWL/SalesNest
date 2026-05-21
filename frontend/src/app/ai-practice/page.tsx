'use client';

import { Suspense } from 'react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import { PlaygroundView } from '@/features/playground/components';
import { RouteLoadingFallback } from '@/components/ui/route-morph-loading';

export default function AIPracticePage() {
  return (
    <Suspense fallback={<RouteLoadingFallback label="Loading Hatch practice" />}>
      <ProtectedRoute>
        <AppShell>
          <div className="flex-1 overflow-y-auto px-8 py-8 font-sans not-italic">
            <div className="max-w-[1400px] mx-auto space-y-8">
              <div className="flex items-center gap-4">
                <TrainingFlowBackButton href="/training" ariaLabel="Back to Practice Hub" />

                <div className="min-w-0">
                  <h1 className="text-3xl font-bold text-primary tracking-wide uppercase not-italic">
                    HATCH PRACTICE
                  </h1>
                  <p className="text-sm text-muted-foreground mt-1 not-italic font-normal">
                    Pick a scenario and jump into a call
                  </p>
                </div>
              </div>

              <PlaygroundView />
            </div>
          </div>
        </AppShell>
      </ProtectedRoute>
    </Suspense>
  );
}
