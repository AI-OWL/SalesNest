'use client';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { OnboardingLogoutControl } from '@/app/onboarding/components/OnboardingLogoutControl';

/** Path picker: fill viewport column without page scroll; nested flows unchanged. */
export function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const { initialized, role } = useAuthStore();
  const isTeamFullScreen = pathname === '/onboarding/team';
  const isPathPickerLanding = pathname === '/onboarding';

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
      <OnboardingLogoutControl />
    </div>
  );
}