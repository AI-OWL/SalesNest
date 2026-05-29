'use client';

import { Suspense } from 'react';
import { TeamOnboardingFlow } from '@/features/onboarding/TeamOnboardingFlow';
import { TeamOnboardingLoadingScreen } from '@/components/ui/progress-loading-state';

export default function TeamOnboardingPage() {
  return (
    <Suspense fallback={<TeamOnboardingLoadingScreen />}>
      <TeamOnboardingFlow />
    </Suspense>
  );
}
