'use client';

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { SimplifiedTeamOnboardingFlow } from '@/features/onboarding/SimplifiedTeamOnboardingFlow';
import { TeamOnboardingLoadingScreen } from '@/components/ui/progress-loading-state';

function OwnerStoreDnaInner() {
  const router = useRouter();
  return (
    <SimplifiedTeamOnboardingFlow
      onOwnerBack={() => router.push('/owner/locations')}
    />
  );
}

export default function OwnerStoreDnaPage() {
  return (
    <Suspense fallback={<TeamOnboardingLoadingScreen />}>
      <OwnerStoreDnaInner />
    </Suspense>
  );
}
