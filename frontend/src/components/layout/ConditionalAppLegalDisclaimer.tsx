'use client';

import { usePathname } from 'next/navigation';
import { onboardingShellRowClass } from '@/app/onboarding/onboardingShellClasses';
import { AppLegalDisclaimer } from '@/components/layout/AppLegalDisclaimer';
import { pathnameUsesAppShellDashboardFooter } from '@/components/layout/pathnameUsesAppShellDashboardFooter';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';

/** Hatch routes that still show the global training / legal notice (admin DNA surfaces). */
function hatchPathShowsLegalFooter(pathname: string): boolean {
  return (
    pathname.startsWith('/hatch/admin/company-dna') ||
    pathname.startsWith('/hatch/setup/dna')
  );
}

/** Hides the global legal footer on Hatch surfaces (full-bleed training admin UX). */
export function ConditionalAppLegalDisclaimer() {
  const pathname = usePathname() ?? '';
  const { role } = useAuthStore();

  if (pathnameUsesAppShellDashboardFooter(pathname)) return null;

  const hideHatchFooter = pathname.startsWith('/hatch') && !hatchPathShowsLegalFooter(pathname);

  // Sales reps should always get the same global home footer
  // across app routes (including hatch/workspace pages).
  if (role === 'salesrep') {
    return <AppLegalDisclaimer />;
  }

  if (
    hideHatchFooter ||
    pathname.startsWith('/library') ||
    pathname.startsWith('/lab') ||
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/workspace' ||
    pathname.startsWith('/workspace/') ||
    pathname === '/analytics' ||
    pathname.startsWith('/analytics/') ||
    pathname === '/sessions' ||
    pathname.startsWith('/sessions/') ||
    pathname === '/team' ||
    pathname.startsWith('/team/')
  )
    return null;

  /** Home has no stacked marketing footer; `/lp` and `/help` use their own shells. */
  if (pathname === '/' || pathname.startsWith('/help') || pathname.startsWith('/lp')) return null;

  /** Integrations ships a single merged footer inside the page column. */
  if (pathname.startsWith('/settings/integrations')) return null;

  const isSplitCoachOnboarding =
    pathname === '/onboarding/individual' || pathname === '/onboarding/team';

  if (isSplitCoachOnboarding) {
    return (
      <AppLegalDisclaimer
        className={
          // Sit above the fixed Live Coach rail (z-35) so the bar reads full-width; align copy with main column.
          'z-[45] px-0 py-0'
        }
        contentWrapperClassName={cn(
          onboardingShellRowClass(),
          'max-w-none text-center'
        )}
      />
    );
  }

  return <AppLegalDisclaimer />;
}
