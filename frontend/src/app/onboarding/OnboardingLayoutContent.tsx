'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useAuthStore } from '@/store/authStore';
import { OnboardingHeaderActions } from '@/app/onboarding/components/OnboardingHeaderActions';
import { OnboardingSkipControl } from '@/app/onboarding/components/OnboardingSkipControl';
import { useLoginSplashStore } from '@/store/loginSplashStore';

/** Path picker: fill viewport column without page scroll; nested flows unchanged. */
export function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { initialized, role, profile } = useAuthStore();
  const isTeamFullScreen = pathname === '/onboarding/team';
  const isPathPickerLanding = pathname === '/onboarding';

  const hideLoginSplash = useLoginSplashStore((s) => s.hide);

  useEffect(() => {
    if (initialized && role === 'salesrep') {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [initialized, role, router]);

  useEffect(() => {
    if (!initialized || !profile?.onboarding_completed) return;
    router.replace(defaultAppHomeForRole(role));
  }, [initialized, profile?.onboarding_completed, role, router]);

  useEffect(() => {
    const id = window.setTimeout(() => hideLoginSplash(), 600);
    return () => window.clearTimeout(id);
  }, [hideLoginSplash]);

  // Don't flash onboarding UI for sales reps while redirect fires
  if (initialized && role === 'salesrep') return null;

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