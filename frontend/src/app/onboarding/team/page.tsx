'use client';

import { Suspense } from 'react';
import { TeamOnboardingFlow } from '@/features/onboarding/TeamOnboardingFlow';
import { RouteLoadingFallback } from '@/components/ui/route-morph-loading';

export default function TeamOnboardingPage() {
  return (
    <Suspense fallback={<RouteLoadingFallback label="Loading team setup" />}>
      <TeamOnboardingFlow />
    </Suspense>
  );
}
