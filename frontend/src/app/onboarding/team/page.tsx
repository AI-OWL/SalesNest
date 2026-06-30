'use client';

import { Suspense } from 'react';
import { SimplifiedTeamOnboardingFlow } from '@/features/onboarding/SimplifiedTeamOnboardingFlow';
import { TeamOnboardingLoadingScreen } from '@/components/ui/progress-loading-state';

export default function TeamOnboardingPage() {
  return (
    <Suspense fallback={<TeamOnboardingLoadingScreen />}>
      <SimplifiedTeamOnboardingFlow />
    </Suspense>
  );
}
