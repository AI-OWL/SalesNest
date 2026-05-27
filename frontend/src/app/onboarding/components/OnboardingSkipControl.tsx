'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { skipOnboarding } from '@/lib/onboardingComplete';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { isSafeInternalReturnPath } from '@/lib/crmOAuthReturnTo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Fixed control to leave onboarding when the flow is blocked or too long.
 * Shown for any signed-in session (including anonymous path exploration).
 */
export function OnboardingSkipControl() {
  const router = useRouter();
  const initialized = useAuthStore((s) => s.initialized);
  const user = useAuthStore((s) => s.user);
  const role = useAuthStore((s) => s.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible = initialized && Boolean(user);

  const handleSkip = useCallback(async () => {
    if (busy) return;
    const ok = window.confirm(
      'Skip setup for now? You can finish company details later from your workspace.',
    );
    if (!ok) return;

    setBusy(true);
    setError(null);
    try {
      const result = await skipOnboarding();
      try {
        useOnboardingStore.getState().reset();
      } catch {
        /* ignore */
      }

      if (user?.is_anonymous) {
        router.replace('/auth/login?redirect=%2Fhome');
        return;
      }

      const hinted =
        result.redirect_to && isSafeInternalReturnPath(result.redirect_to)
          ? result.redirect_to
          : null;
      router.replace(hinted ?? defaultAppHomeForRole(role));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not skip setup');
    } finally {
      setBusy(false);
    }
  }, [busy, router, role, user?.is_anonymous]);

  if (!visible) return null;

  return (
    <div
      className={cn(
        'pointer-events-none fixed left-0 top-0 z-[32] flex flex-col items-start gap-1',
        'pt-[max(0.75rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))]',
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() => void handleSkip()}
        className={cn(
          'pointer-events-auto h-9 rounded-full border border-[color:var(--line)]/80 px-3',
          'bg-[color:var(--s1)]/90 text-xs font-medium text-[color:var(--t2)] shadow-sm backdrop-blur-sm',
          'hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
        )}
      >
        {busy ? 'Skipping…' : 'Skip setup'}
      </Button>
      {error ? (
        <p className="pointer-events-auto max-w-[14rem] rounded-md bg-destructive/10 px-2 py-1 text-[11px] text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
