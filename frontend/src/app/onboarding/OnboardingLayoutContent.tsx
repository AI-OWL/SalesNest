'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/**
 * Unified flows use a fixed top bar + pt-14; the path-picker landing (`/onboarding`) keeps the original flush layout.
 */
export function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const isPathPickerLanding = pathname === '/onboarding';
  const isTeamFullScreen = pathname === '/onboarding/team';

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
