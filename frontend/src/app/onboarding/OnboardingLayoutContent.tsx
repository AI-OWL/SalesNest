'use client';
import { useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useAuthStore } from '@/store/authStore';
import { OnboardingHeaderActions } from '@/app/onboarding/components/OnboardingHeaderActions';
import { useLoginSplashStore } from '@/store/loginSplashStore';
import {
  repNeedsWorkspaceIntegrationsOnboarding,
  repOnboardingAllowedPath,
  REP_WORKSPACE_INTEGRATIONS_PATH,
  shouldSkipAdminTeamOnboarding,
} from '@/lib/repWorkspaceIntegrationsOnboarding';
import {
  profileMustChangePassword,
  requiredPasswordChangeHref,
} from '@/lib/auth/mustChangePassword';
import {
  dnaReviewGateAllowedPath,
  profileNeedsDnaReview,
  teamDnaReviewHref,
} from '@/lib/auth/dnaReviewPending';

/** Path picker: fill viewport column without page scroll; nested flows unchanged. */
export function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const router = useRouter();
  const { initialized, role, profile, user } = useAuthStore();
  const isTeamFullScreen = pathname === '/onboarding/team';
  const isTeamReview = (pathname.split('?')[0] ?? '') === '/onboarding/team/review';
  const isTeamResume =
    (pathname.split('?')[0] ?? '') === '/onboarding/team' && searchParams.get('resume') === '1';
  const isPathPickerLanding = pathname === '/onboarding';
  const isTestOnboarding = searchParams.get('test') === '1';

  const hideLoginSplash = useLoginSplashStore((s) => s.hide);

  // Forced password reset — must run before other onboarding redirects (provisioned admins).
  useEffect(() => {
    if (isTestOnboarding || !initialized || !user || user.is_anonymous || !profile) return;
    if (!profileMustChangePassword(profile)) return;
    if (pathname.startsWith('/auth/')) return;
    const qs = searchParams.toString();
    const redirectTarget = qs ? `${pathname}?${qs}` : pathname;
    router.replace(requiredPasswordChangeHref(redirectTarget));
  }, [initialized, user, profile, router, pathname, searchParams, isTestOnboarding]);

  useEffect(() => {
    if (!initialized || !user || user.is_anonymous || !profile) return;
    if (!shouldSkipAdminTeamOnboarding(profile, role)) return;
    if (repNeedsWorkspaceIntegrationsOnboarding(profile, role)) {
      if (!repOnboardingAllowedPath(pathname)) {
        router.replace(REP_WORKSPACE_INTEGRATIONS_PATH);
      }
      return;
    }
    if (pathname.startsWith('/onboarding')) {
      router.replace(defaultAppHomeForRole(role ?? 'salesrep'));
    }
  }, [initialized, user, profile, role, router, pathname]);

  useEffect(() => {
    if (isTestOnboarding || isTeamReview || isTeamResume) return;
    if (!initialized || !user || !profile?.onboarding_completed) return;
    if (
      shouldSkipAdminTeamOnboarding(profile, role) &&
      repNeedsWorkspaceIntegrationsOnboarding(profile, role)
    ) {
      return;
    }
    router.replace(defaultAppHomeForRole(role));
  }, [
    initialized,
    user,
    profile?.onboarding_completed,
    role,
    router,
    isTestOnboarding,
    isTeamReview,
    isTeamResume,
  ]);

  // Required step 9 gate — completed team admins must confirm DNA before other onboarding pages.
  useEffect(() => {
    if (isTestOnboarding || !initialized || !user || user.is_anonymous) return;
    if (shouldSkipAdminTeamOnboarding(profile, role)) return;
    if (isTeamReview && !profileNeedsDnaReview(profile)) {
      router.replace(defaultAppHomeForRole(role));
      return;
    }
    if (!profileNeedsDnaReview(profile)) return;
    if (dnaReviewGateAllowedPath(pathname, searchParams)) return;
    router.replace(teamDnaReviewHref(profile?.organization_id));
  }, [initialized, user, profile, role, router, pathname, searchParams, isTestOnboarding, isTeamReview]);

  useEffect(() => {
    const id = window.setTimeout(() => hideLoginSplash(), 600);
    return () => window.clearTimeout(id);
  }, [hideLoginSplash]);

  if (initialized && user && !user.is_anonymous && !profile) return null;

  if (initialized && user && profile && shouldSkipAdminTeamOnboarding(profile, role)) {
    if (
      repNeedsWorkspaceIntegrationsOnboarding(profile, role) &&
      repOnboardingAllowedPath(pathname)
    ) {
      /* Rep workspace connect onboarding */
    } else {
      return null;
    }
  }

  if (
    initialized &&
    user &&
    !user.is_anonymous &&
    !isTestOnboarding &&
    profile &&
    profileMustChangePassword(profile) &&
    !pathname.startsWith('/auth/')
  ) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        isTeamFullScreen && 'min-h-0',
        isPathPickerLanding && 'min-h-0 overflow-hidden',
      )}
    >
      {children}
      <OnboardingHeaderActions />
    </div>
  );
}