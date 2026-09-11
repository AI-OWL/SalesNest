'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { shouldSkipProductOnboarding } from '@/lib/repWorkspaceIntegrationsOnboarding';
import { isOwnerRole } from '@/lib/auth/roles';
import { isFirstTimeCompanyDnaOnboardingUser } from '@/lib/firstTimeCompanyDnaOnboarding';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { selectOnboardingPath } from '@/lib/onboardingComplete';
import { getTeamOnboardingDraft, shouldOfferTeamResume } from '@/lib/teamOnboardingPersistence';
import { cn } from '@/lib/utils';
import type { OnboardingPathChoice } from './components/PathSelector';
import { PathSelector } from './components/PathSelector';
import { OnboardingTopProgress } from './components/OnboardingTopProgress';
import type { OnboardingPath } from '@/types/onboarding';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';

const TOTAL_STEPS = 4;

function OnboardingPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isTestFlow = searchParams.get('test') === '1';
  const teamPath = isTestFlow ? '/onboarding/team?test=1' : '/onboarding/team';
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

    if (!isTestFlow && user && !user.is_anonymous && shouldSkipProductOnboarding(profile, role)) {
      router.replace(defaultAppHomeForRole('salesrep'));
      return;
    }

    if (!isTestFlow && user && !user.is_anonymous && isOwnerRole(role) && !profile?.onboarding_completed) {
      router.replace('/onboarding/owner');
      return;
    }

    if (!isTestFlow && user && !user.is_anonymous && profile?.onboarding_completed) {
      router.replace(defaultAppHomeForRole(role));
      return;
    }

    if (
      !isTestFlow &&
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
      !isTestFlow &&
      user &&
      !user.is_anonymous &&
      profile &&
      !profile.onboarding_completed &&
      isFirstTimeCompanyDnaOnboardingUser(profile, user)
    ) {
      router.replace('/onboarding/team');
      return;
    }

    if (!isTestFlow && user && !user.is_anonymous && profile && !profile.onboarding_completed) {
      const draft = getTeamOnboardingDraft(profile as Record<string, unknown>);
      if (draft && shouldOfferTeamResume(draft)) {
        router.replace('/onboarding/team');
        return;
      }
    }

    if (!user) {
      signInAnonymously().then(() => {
        setIsChecking(false);
      });
      return;
    }

    setIsChecking(false);
  }, [initialized, user, profile, role, router, fetchProfile, signInAnonymously, completionRefreshUserId, isTestFlow]);

  async function handlePathSelect(choice: OnboardingPathChoice) {
    const path: OnboardingPath = choice.path;
    setPath(path);
    if (choice.path === 'team') setTeamSize(choice.teamSize);

    if (user && !user.is_anonymous && !isTestFlow) {
      try {
        await selectOnboardingPath(path);
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (message.toLowerCase().includes('onboarding already completed')) {
          await fetchProfile();
          router.replace(defaultAppHomeForRole(useAuthStore.getState().role));
          return;
        }
      }
    }

    if (choice.path === 'team') {
      router.push(teamPath);
      return;
    }
    router.push('/lp/request-demo?source=onboarding');
  }

  if (!initialized || isChecking) {
    return (
      <div
        className={cn(
          'fixed inset-0 z-[1] flex items-center justify-center bg-[color:var(--bg)] text-[color:var(--t2)]',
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
        'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]',
        colorSchemeClass,
      )}
      style={onbThemeStyle}
    >
      <div className="fixed left-0 right-0 top-0 z-[3] bg-[color:var(--bg)] px-4 sm:pl-6 sm:pr-28">
        <OnboardingTopProgress
          fullWidthBar
          onBack={() => router.push('/')}
          currentStep={1}
          totalSteps={TOTAL_STEPS}
          label="Welcome"
        />
      </div>

      <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col overflow-y-auto px-4 pb-8 pt-14 sm:px-6 sm:pt-16">
        <div className="py-4 sm:py-8">
          <PathSelector onSelect={(choice) => void handlePathSelect(choice)} />
        </div>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 z-[1] flex items-center justify-center bg-[color:var(--bg)] text-[color:var(--t2)]">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-2 border-[color:var(--line)] border-t-[color:var(--onb-blue)]" />
        </div>
      }
    >
      <OnboardingPageContent />
    </Suspense>
  );
}
