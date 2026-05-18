'use client';

import { Suspense } from 'react';
import { IndividualOnboardingFlow } from '@/features/onboarding/IndividualOnboardingFlow';
import { RouteLoadingFallback } from '@/components/ui/route-morph-loading';

export default function IndividualOnboardingPage() {
  return (
    <Suspense fallback={<RouteLoadingFallback label="Loading setup" />}>
      <IndividualOnboardingFlow />
    </Suspense>
  );
}
