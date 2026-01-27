'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { OnboardingProgress } from '../../components/OnboardingProgress';

export default function TeamStep3Page() {
  const router = useRouter();

  useEffect(() => {
    // Auto-redirect to invite step (placeholder for future sign-up check logic)
    router.replace('/onboarding/team/step-4');
  }, [router]);

  return (
    <>
      <OnboardingProgress step={3} totalSteps={5} pathLabel="Team Setup" />
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    </>
  );
}
