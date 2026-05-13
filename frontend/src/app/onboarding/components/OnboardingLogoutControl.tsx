'use client';

import { useCallback } from 'react';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Fixed top-right sign-out during onboarding. Drafts are server-side; session-only
 * resume flags are cleared in signOut so the next login can show “Welcome back” cleanly.
 */
export function OnboardingLogoutControl() {
  const pathname = usePathname() ?? '';
  const initialized = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);

  const visible = initialized && user && !user.is_anonymous;

  const handleLogout = useCallback(() => {
    const here = pathname || '/onboarding';
    const login = `/auth/login?redirect=${encodeURIComponent(here)}`;
    void signOut(login);
  }, [pathname, signOut]);

  if (!visible) return null;

  return (
    <div
      className={cn(
        'pointer-events-none fixed right-0 top-0 z-[32] flex items-center',
        'pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))]',
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={handleLogout}
        className={cn(
          'pointer-events-auto h-10 w-10 rounded-full border border-[color:var(--line)]/80',
          'bg-[color:var(--s1)]/90 text-[color:var(--t2)] shadow-sm backdrop-blur-sm',
          'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
          'focus-visible:ring-2 focus-visible:ring-[color:var(--onb-blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0c0e]',
        )}
        aria-label="Log out (your setup is saved; sign back in to continue)"
        title="Log out — progress is saved to your account. Sign in again to continue where you left off."
      >
        <LogOut className="h-[18px] w-[18px]" strokeWidth={2.25} aria-hidden />
      </Button>
    </div>
  );
}
