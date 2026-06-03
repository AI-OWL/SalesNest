'use client';

import { useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import { OnboardingThemeToggle } from './OnboardingThemeToggle';

const iconBtn =
  'inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]';

/**
 * Minimal top-right onboarding chrome: theme + optional sign-out.
 */
export function OnboardingHeaderActions() {
  const pathname = usePathname() ?? '';
  const initialized = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);

  const showLogout = initialized && user && !user.is_anonymous;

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
        className="pointer-events-auto flex items-center gap-0.5"
        role="toolbar"
        aria-label="Onboarding options"
      >
        <OnboardingThemeToggle className={iconBtn} />
        {showLogout ? (
          <>
            <span className="mx-0.5 h-3.5 w-px bg-[color:var(--line)]" aria-hidden />
            <button
              type="button"
              onClick={handleLogout}
              className={iconBtn}
              aria-label="Log out"
              title="Log out"
            >
              <LogOut className="size-[15px]" strokeWidth={1.75} aria-hidden />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
