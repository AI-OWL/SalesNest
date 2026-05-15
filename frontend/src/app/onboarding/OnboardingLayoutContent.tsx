'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { OnboardingLogoutControl } from '@/app/onboarding/components/OnboardingLogoutControl';

/** Path picker: fill viewport column without page scroll; nested flows unchanged. */
export function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { initialized, role } = useAuthStore();
  const isTeamFullScreen = pathname === '/onboarding/team';
  const isPathPickerLanding = pathname === '/onboarding';

  // Org onboarding (path picker, team flow, company-dna wizard, etc.) is for owners/admins — not sales reps.
  useEffect(() => {
    if (!initialized) return;
    if (role !== 'salesrep') return;
    const dest = defaultAppHomeForRole(role);
    router.replace(dest);
  }, [initialized, role, router]);

  if (initialized && role === 'salesrep') {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center bg-background px-4 text-center">
        <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-muted border-t-primary" aria-hidden />
        <p className="text-sm text-muted-foreground">Taking you to your workspace…</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        isTeamFullScreen && 'min-h-0',
        isPathPickerLanding && 'min-h-0 overflow-hidden'
      )}
    >
      {children}
      <OnboardingLogoutControl />
    </div>
  );
}