'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { selectOnboardingPath } from '@/lib/onboardingComplete';
import { OnboardingContainer } from './components/OnboardingContainer';
import { OnboardingProgressBar } from './components/OnboardingProgressBar';
import { PathSelector } from './components/PathSelector';
import type { OnboardingPath } from '@/types/onboarding';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, profile, initialized, initialize, signInAnonymously } = useAuthStore();
  const { setPath } = useOnboardingStore();
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized) return;

    // Real user with completed onboarding → go to dashboard
    if (user && !user.is_anonymous && profile?.onboarding_completed) {
      router.replace('/home');
      return;
    }

    // No user at all → sign in anonymously (invisible)
    if (!user) {
      signInAnonymously().then(() => {
        setIsChecking(false);
      });
      return;
    }

    // User exists (anonymous or real-incomplete) → show path selector
    setIsChecking(false);
  }, [initialized, user, profile, router, signInAnonymously]);

  async function handlePathSelect(path: OnboardingPath) {
    setPath(path);

    // Only call backend for non-anonymous users
    if (user && !user.is_anonymous) {
      try {
        await selectOnboardingPath(path);
      } catch {
        // Non-blocking — path is stored locally regardless
      }
    }

    if (path === 'individual') {
      router.push('/onboarding/individual/step-0');
    } else {
      // Team or Organization: go straight to step-1
      // Hatch decision comes after step-4, before step-5
      router.push('/onboarding/team/step-1');
    }
  }

  if (!initialized || isChecking) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <OnboardingProgressBar currentStep={0} totalSteps={7} pathLabel="Getting Started" />
      <div className="flex-1 flex items-center justify-center px-4 pt-20 pb-8">
        <OnboardingContainer>
          <PathSelector onSelect={handlePathSelect} />
        </OnboardingContainer>
      </div>
      <p className="text-center text-xs text-muted-foreground/60 pb-6">
        Already have an account?{' '}
        <button
          onClick={() => router.push('/auth/login')}
          className="underline hover:text-muted-foreground transition-colors"
        >
          Sign in
        </button>
      </p>
    </>
  );
}
