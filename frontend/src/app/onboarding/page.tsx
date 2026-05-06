'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { selectOnboardingPath } from '@/lib/onboardingComplete';
import { cn } from '@/lib/utils';
import { onboardingShellRowClass } from '@/app/onboarding/onboardingShellClasses';
import { PathSelector } from './components/PathSelector';
import type { OnboardingPath } from '@/types/onboarding';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, profile, initialized, initialize, signInAnonymously, role } = useAuthStore();
  const { setPath } = useOnboardingStore();
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized) return;

    // Sales reps never belong in onboarding — send to /home immediately
    if (user && !user.is_anonymous && role === 'salesrep') {
      router.replace('/home');
      return;
    }

    // Real user with completed onboarding → go to their home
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
  }, [initialized, user, profile, role, router, signInAnonymously]);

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
      router.push('/onboarding/individual');
    } else if (path === 'team') {
      router.push('/onboarding/team');
    } else {
      router.push('/lp/request-demo?source=onboarding');
    }
  }

  if (!initialized || isChecking) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-2 border-muted-foreground/30 border-t-emerald-500 mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="relative flex flex-1 flex-col overflow-x-hidden">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_60%_at_50%_-15%,hsl(var(--primary)/0.11),transparent_55%)]"
          aria-hidden
        />
        <div
          className={cn(
            'relative flex flex-1 flex-col pb-10 pt-6 md:pb-14 md:pt-8',
            onboardingShellRowClass({ reserveRail: false })
          )}
        >
          <PathSelector onSelect={handlePathSelect} />
        </div>
      </div>
      <p className="pb-8 text-center text-xs text-[#8E8E9A]">
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => router.push('/auth/login')}
          className="font-medium text-[#4F8EF7] underline underline-offset-4 transition-colors hover:text-[#3D7DE0]"
        >
          Sign in
        </button>
      </p>
    </>
  );
}