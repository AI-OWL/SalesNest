'use client';

import { Suspense } from 'react';
import { TeamOnboardingReviewStep } from '@/features/onboarding/TeamOnboardingReviewStep';
import { TeamOnboardingLoadingScreen } from '@/components/ui/progress-loading-state';

/** Step 9 — review extracted workspace after processing (linked from 8a email). */
export default function TeamOnboardingReviewPage() {
  return (
    <Suspense fallback={<TeamOnboardingLoadingScreen />}>
      <TeamOnboardingReviewStep />
    </Suspense>
  );
}
