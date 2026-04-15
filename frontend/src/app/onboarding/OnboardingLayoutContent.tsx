'use client';

import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

/**
 * Unified flows use a fixed top bar + pt-14; the path-picker landing (`/onboarding`) keeps the original flush layout.
 */
export function OnboardingLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const isPathPickerLanding = pathname === '/onboarding';

  return (
    <div
      className={cn('flex min-h-0 flex-1 flex-col', !isPathPickerLanding && 'pt-14')}
    >
      {children}
    </div>
  );
}
