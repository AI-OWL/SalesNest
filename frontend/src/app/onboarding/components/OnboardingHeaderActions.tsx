'use client';

import { useCallback } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import { OnboardingThemeToggle } from './OnboardingThemeToggle';

const iconBtn =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]';

/**
 * Minimal top-right onboarding chrome: theme + optional sign-out.
 */
export function OnboardingHeaderActions() {
  const pathname = usePathname() ?? '';
  const searchParams = useSearchParams();
  const initialized = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);

  const pathBase = pathname.split('?')[0] ?? '';
  const isTeamReview = pathBase === '/onboarding/team/review';
  const isTestTeamReview =
    (pathBase === '/onboarding/team/review' || pathBase === '/onboarding/team') &&
    searchParams.get('test') === '1';

  const showLogout =
    initialized && user && (!user.is_anonymous || isTeamReview || isTestTeamReview);

  const handleLogout = useCallback(() => {
    const here = pathname || '/onboarding';
    const login = `/auth/login?redirect=${encodeURIComponent(here)}`;
    void signOut(login);
  }, [pathname, signOut]);

  return (
    <div
      className={cn(
        'pointer-events-none fixed right-0 top-0 z-[33]',
        'pt-[max(0.625rem,env(safe-area-inset-top))] pr-[max(0.875rem,env(safe-area-inset-right))]',
      )}
    >
      <div
        className={cn(
          'pointer-events-auto flex items-center gap-0.5 rounded-full border border-[color:var(--line2)]',
          'bg-[color:var(--s1)]/95 p-1 shadow-[0_1px_4px_rgba(0,0,0,0.08)] backdrop-blur-sm',
        )}
        role="toolbar"
        aria-label="Onboarding options"
      >
        <OnboardingThemeToggle className={iconBtn} />
        {showLogout ? (
          <>
            <span className="mx-0.5 h-4 w-px bg-[color:var(--line2)]" aria-hidden />
            <button
              type="button"
              onClick={handleLogout}
              className={iconBtn}
              aria-label="Log out"
              title="Log out"
            >
              <LogOut className="size-4" strokeWidth={2} aria-hidden />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
