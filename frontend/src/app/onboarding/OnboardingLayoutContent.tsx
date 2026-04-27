'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

/**
 * Unified flows use a fixed top bar + pt-14; the path-picker landing
 * (`/onboarding`) keeps the original flush layout.
 *
 * Sales reps (role === 'salesrep') are never allowed into onboarding —
 * bounce them to /home immediately.
 */
export function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { role, initialized } = useAuthStore();

  useEffect(() => {
    if (!initialized) return;
    if (role === 'salesrep') {
      router.replace('/home');
    }
  }, [initialized, role, router]);

  const isPathPickerLanding = pathname === '/onboarding';
  const isTeamFullScreen = pathname === '/onboarding/team';

  // Don't flash onboarding UI for sales reps while redirect fires
  if (initialized && role === 'salesrep') return null;

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        !isPathPickerLanding && !isTeamFullScreen && 'pt-14',
        isTeamFullScreen && 'min-h-0',
      )}
    >
      {children}
    </div>
  );
}