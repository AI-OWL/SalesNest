'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { selectOnboardingPath } from '@/lib/onboardingComplete';
import { OnboardingContainer } from './components/OnboardingContainer';
import { PathSelector } from './components/PathSelector';
import { HatchDecisionModal } from './components/HatchDecisionModal';
import type { OnboardingPath } from '@/types/onboarding';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, profile, initialized, initialize, signInAnonymously } = useAuthStore();
  const { setPath, setHatchEnabled } = useOnboardingStore();
  const [isChecking, setIsChecking] = useState(true);
  const [showHatchModal, setShowHatchModal] = useState(false);
  const [pendingPath, setPendingPath] = useState<OnboardingPath | null>(null);

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized) return;

    // Real user with completed onboarding → go to dashboard
    if (user && !user.is_anonymous && profile?.onboarding_completed) {
      router.replace('/dashboard');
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
      // Team or Organization: show Hatch decision modal
      setPendingPath(path);
      setShowHatchModal(true);
    }
  }

  function handleHatchEnable() {
    setHatchEnabled(true);
    setShowHatchModal(false);
    router.push('/onboarding/team/step-1');
  }

  function handleHatchSkip() {
    setHatchEnabled(false);
    setShowHatchModal(false);
    router.push('/onboarding/team/step-1');
  }

  if (!initialized || isChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <OnboardingContainer>
        <PathSelector onSelect={handlePathSelect} />
      </OnboardingContainer>
      <HatchDecisionModal
        open={showHatchModal}
        onEnable={handleHatchEnable}
        onSkip={handleHatchSkip}
      />
    </div>
  );
}
