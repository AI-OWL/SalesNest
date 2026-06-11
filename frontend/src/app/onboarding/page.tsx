'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { isFirstTimeCompanyDnaOnboardingUser } from '@/lib/firstTimeCompanyDnaOnboarding';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { selectOnboardingPath } from '@/lib/onboardingComplete';
import { getTeamOnboardingDraft, shouldOfferTeamResume } from '@/lib/teamOnboardingPersistence';
import { cn } from '@/lib/utils';
import { onboardingShellRowClass } from '@/app/onboarding/onboardingShellClasses';
import type { OnboardingPathChoice } from './components/PathSelector';
import { OnboardingEntryFlow } from './components/OnboardingEntryFlow';
import { OnboardingTopProgress } from './components/OnboardingTopProgress';
import type { OnboardingPath } from '@/types/onboarding';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, profile, role, initialized, initialize, fetchProfile, signInAnonymously } = useAuthStore();
  const { setPath, setTeamSize } = useOnboardingStore();
  const [isChecking, setIsChecking] = useState(true);
  const [completionRefreshUserId, setCompletionRefreshUserId] = useState<string | null>(null);
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    setCompletionRefreshUserId(null);
  }, [user?.id]);

  useEffect(() => {
    if (!initialized) return;

    // Sales reps never belong in onboarding — send to their workspace home
    if (user && !user.is_anonymous && role === 'salesrep') {
      router.replace(defaultAppHomeForRole(role));
      return;
    }

    // Real user with completed onboarding → admin panel or rep home
    if (user && !user.is_anonymous && profile?.onboarding_completed) {
      router.replace(defaultAppHomeForRole(role));
      return;
    }

    // A just-completed onboarding can leave the client with a stale incomplete profile.
    // Confirm with the API before showing the path picker again.
    if (
      user &&
      !user.is_anonymous &&
      profile &&
      !profile.onboarding_completed &&
      completionRefreshUserId !== user.id
    ) {
      setIsChecking(true);
      let cancelled = false;
      void fetchProfile().finally(() => {
        if (cancelled) return;
        setCompletionRefreshUserId(user.id);
      });
      return () => {
        cancelled = true;
      };
    }

    if (
      user &&
      !user.is_anonymous &&
      profile &&
      !profile.onboarding_completed &&
      isFirstTimeCompanyDnaOnboardingUser(profile, user)
    ) {
      router.replace('/onboarding/company-dna');
      return;
    }

    if (user && !user.is_anonymous && profile && !profile.onboarding_completed) {
      const draft = getTeamOnboardingDraft(profile as Record<string, unknown>);
      if (draft && shouldOfferTeamResume(draft)) {
        router.replace('/onboarding/team');
        return;
      }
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
  }, [initialized, user, profile, role, router, fetchProfile, signInAnonymously, completionRefreshUserId]);

  async function handlePathSelect(choice: OnboardingPathChoice) {
    const path: OnboardingPath = choice.path;
    setPath(path);
    if (choice.path === 'team') setTeamSize(choice.teamSize);

    // Only call backend for non-anonymous users
    if (user && !user.is_anonymous) {
      try {
        await selectOnboardingPath(path);
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (message.toLowerCase().includes('onboarding already completed')) {
          await fetchProfile();
          router.replace(defaultAppHomeForRole(useAuthStore.getState().role));
          return;
        }
        // Non-blocking — path is stored locally regardless
      }
    }

    if (choice.path === 'team') {
      router.push('/onboarding/team');
      return;
    }
    router.push('/lp/request-demo?source=onboarding');
  }

  async function handleEnterprisePath() {
    setPath('organization');
    if (user && !user.is_anonymous) {
      try {
        await selectOnboardingPath('organization');
      } catch {
        /* non-blocking */
      }
    }
    router.push('/lp/request-demo?source=onboarding');
  }

  if (!initialized || isChecking) {
    return (
      <div
        className={cn(
          'flex flex-1 items-center justify-center bg-[color:var(--bg)] text-[color:var(--t2)]',
          colorSchemeClass,
        )}
        style={onbThemeStyle}
      >
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-2 border-[color:var(--line)] border-t-[color:var(--onb-blue)]" />
          <p className="text-sm text-[color:var(--t2)]">Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]',
        colorSchemeClass,
      )}
      style={onbThemeStyle}
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_55%_at_50%_-18%,rgba(59,130,246,0.07),transparent_58%)]"
        aria-hidden
      />
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 border-b border-[color:var(--line)] bg-[color:var(--bg)]/94 backdrop-blur-md">
        <div className="px-4 pb-2 pt-[max(0.4rem,env(safe-area-inset-top))] pl-[5.5rem] pr-[5.5rem] sm:pl-28 sm:pr-28">
          <OnboardingTopProgress currentStep={1} label="Company & team" />
        </div>
      </div>
      <div
        className={cn(
          'relative flex min-h-0 flex-1 flex-col overflow-hidden pt-[max(3rem,calc(env(safe-area-inset-top)+2.5rem))] sm:pt-[max(3.25rem,calc(env(safe-area-inset-top)+2.75rem))]',
          onboardingShellRowClass({ reserveRail: false }),
        )}
      >
        <div className="mx-auto flex w-full min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-8 sm:px-6 sm:pb-10">
          <div className="my-auto flex w-full flex-col py-6 sm:py-10">
            <OnboardingEntryFlow
              onComplete={handlePathSelect}
              onEnterprise={() => void handleEnterprisePath()}
            />
          </div>
        </div>
      </div>
    </div>
  );
}