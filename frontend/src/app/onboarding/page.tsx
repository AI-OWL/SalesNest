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
      <OnboardingProgressBar currentStep={0} totalSteps={6} pathLabel="Getting Started" />
      <div className="flex-1 flex items-center justify-center px-4 pt-8 pb-8 md:pt-10">
        <OnboardingContainer>
          <PathSelector onSelect={handlePathSelect} />
        </OnboardingContainer>
      </div>
      <p className="text-center text-xs text-muted-foreground dark:text-white pb-6">
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => router.push('/auth/login')}
          className="underline font-medium text-inherit hover:opacity-90 transition-opacity"
        >
          Sign in
        </button>
      </p>
    </>
  );
}
