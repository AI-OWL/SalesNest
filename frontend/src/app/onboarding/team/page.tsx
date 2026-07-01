'use client';

import { Suspense } from 'react';
import { SimplifiedTeamOnboardingFlow } from '@/features/onboarding/SimplifiedTeamOnboardingFlow';
import { TeamOnboardingLoadingScreen } from '@/components/ui/progress-loading-state';

/** Canonical team onboarding: 3 steps (upload → review → success). */
export default function TeamOnboardingPage() {
  return (
    <Suspense fallback={<TeamOnboardingLoadingScreen />}>
      <SimplifiedTeamOnboardingFlow />
    </Suspense>
  );
}
