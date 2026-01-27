'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { completeIndividualOnboarding } from '@/lib/onboardingComplete';
import { OnboardingProgress } from '../../components/OnboardingProgress';
import { CommitmentStep } from '../../components/CommitmentStep';

export default function IndividualStep5Page() {
  const router = useRouter();
  const { user } = useAuthStore();
  const {
    roleType,
    industries,
    outreachTypes,
    improvementGoals,
    integrations,
    commitmentAccepted,
    setCommitmentAccepted,
  } = useOnboardingStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleComplete() {
    if (!commitmentAccepted || !roleType) return;

    // No user or anonymous user → must create account first
    if (!user || user.is_anonymous) {
      router.push('/onboarding/individual/signup');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await completeIndividualOnboarding({
        role_type: roleType,
        industries,
        outreach_types: outreachTypes,
        improvement_goals: improvementGoals,
        integrations,
        commitment_accepted: commitmentAccepted,
      });
      router.replace('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Failed to complete onboarding');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <OnboardingProgress step={6} totalSteps={6} pathLabel="Nest Setup" />
      {error && (
        <p className="text-sm text-destructive mb-4">{error}</p>
      )}
      <CommitmentStep
        accepted={commitmentAccepted}
        onAcceptChange={setCommitmentAccepted}
        onComplete={handleComplete}
        loading={loading}
      />
    </>
  );
}
