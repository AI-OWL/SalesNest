'use client';

import { Suspense } from 'react';
import { OwnerOnboardingFlow } from '@/features/onboarding/OwnerOnboardingFlow';
import { TeamOnboardingLoadingScreen } from '@/components/ui/progress-loading-state';

export default function OwnerOnboardingPage() {
  return (
    <Suspense fallback={<TeamOnboardingLoadingScreen />}>
      <OwnerOnboardingFlow />
    </Suspense>
  );
}
