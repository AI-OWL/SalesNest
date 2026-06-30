'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useAuthStore } from '@/store/authStore';
import { OnboardingHeaderActions } from '@/app/onboarding/components/OnboardingHeaderActions';
import { OnboardingSkipControl } from '@/app/onboarding/components/OnboardingSkipControl';
import { useLoginSplashStore } from '@/store/loginSplashStore';
import {
  REP_WORKSPACE_INTEGRATIONS_PATH,
  repNeedsWorkspaceIntegrationsOnboarding,
} from '@/lib/repWorkspaceIntegrationsOnboarding';

const SALESREP_ONBOARDING_PATHS = new Set([
  REP_WORKSPACE_INTEGRATIONS_PATH,
  '/onboarding/personal-setup',
]);

/** Path picker: fill viewport column without page scroll; nested flows unchanged. */
export function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { initialized, role, profile, user } = useAuthStore();
  const isTeamFullScreen = pathname === '/onboarding/team';
  const isPathPickerLanding = pathname === '/onboarding';
  const isSalesRepOnboardingPath = SALESREP_ONBOARDING_PATHS.has(pathname.split('?')[0] ?? '');

  const hideLoginSplash = useLoginSplashStore((s) => s.hide);

  useEffect(() => {
    if (!initialized || !user || role !== 'salesrep') return;
    if (isSalesRepOnboardingPath) return;
    if (repNeedsWorkspaceIntegrationsOnboarding(profile, role)) {
      router.replace(REP_WORKSPACE_INTEGRATIONS_PATH);
      return;
    }
    router.replace(defaultAppHomeForRole(role));
  }, [initialized, user, role, profile, router, isSalesRepOnboardingPath]);

  useEffect(() => {
    if (!initialized || !user || !profile?.onboarding_completed) return;
    router.replace(defaultAppHomeForRole(role));
  }, [initialized, user, profile?.onboarding_completed, role, router]);

  useEffect(() => {
    const id = window.setTimeout(() => hideLoginSplash(), 600);
    return () => window.clearTimeout(id);
  }, [hideLoginSplash]);

  // Don't flash admin onboarding UI for sales reps while redirect fires (rep onboarding pages render)
  if (initialized && user && role === 'salesrep' && !isSalesRepOnboardingPath) return null;

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        isTeamFullScreen && 'min-h-0',
        isPathPickerLanding && 'min-h-0 overflow-hidden'
      )}
    >
      {children}
      <OnboardingSkipControl />
      <OnboardingHeaderActions />
    </div>
  );
}