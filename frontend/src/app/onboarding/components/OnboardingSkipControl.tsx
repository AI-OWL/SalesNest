'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { skipOnboarding } from '@/lib/onboardingComplete';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { isSafeInternalReturnPath } from '@/lib/crmOAuthReturnTo';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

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
  const [confirmOpen, setConfirmOpen] = useState(false);

  const visible = initialized && Boolean(user);

  const runSkip = useCallback(async () => {
    if (busy) return;

    setBusy(true);
    setError(null);
    try {
      const result = await skipOnboarding();
      try {
        useOnboardingStore.getState().reset();
      } catch {
        /* ignore */
      }

      setConfirmOpen(false);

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
    <>
      <div
        className={cn(
          'pointer-events-none fixed left-0 top-0 z-[32] flex flex-col items-start gap-1',
          'pt-[max(0.75rem,env(safe-area-inset-top))] pl-[max(0.75rem,env(safe-area-inset-left))]',
        )}
      >
        <button
          type="button"
          disabled={busy}
          onClick={() => setConfirmOpen(true)}
          className={cn(
            'pointer-events-auto inline-flex h-8 items-center rounded-full px-3 text-[12px] font-medium text-[color:var(--t3)]',
            'transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--onb-blue)_35%,transparent)]',
          )}
        >
          {busy ? 'Skipping…' : 'Skip setup'}
        </button>
        {error ? (
          <p className="pointer-events-auto max-w-[14rem] rounded-md bg-destructive/10 px-2 py-1 text-[11px] text-destructive">
            {error}
          </p>
        ) : null}
      </div>

      <Dialog open={confirmOpen} onOpenChange={(open) => !busy && setConfirmOpen(open)}>
        <DialogContent
          showCloseButton={!busy}
          overlayClassName="bg-black/60 backdrop-blur-[6px]"
          className={cn(
            'gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-0',
            'shadow-[0_24px_64px_-16px_rgba(0,0,0,0.5)] sm:max-w-[380px]',
            '[&_[data-slot=dialog-close]]:top-4 [&_[data-slot=dialog-close]]:right-4',
            '[&_[data-slot=dialog-close]]:rounded-lg [&_[data-slot=dialog-close]]:text-[color:var(--t3)]',
            '[&_[data-slot=dialog-close]]:hover:bg-[color:var(--s2)] [&_[data-slot=dialog-close]]:hover:text-[color:var(--t1)]',
          )}
        >
          <div className="px-6 pb-6 pt-7">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Company setup
            </p>
            <DialogTitle className="mt-2 text-left text-[18px] font-semibold leading-snug tracking-[-0.025em] text-[color:var(--t1)]">
              Skip setup for now?
            </DialogTitle>
            <DialogDescription className="mt-2.5 text-left text-[13px] leading-[1.55] text-[color:var(--t2)]">
              You can finish company details anytime from your workspace. Progress on this step
              won&apos;t be saved until onboarding is complete.
            </DialogDescription>

            <div className="mt-7 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void runSkip()}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)]',
                  'transition-colors hover:text-[color:var(--t2)] disabled:opacity-50',
                )}
              >
                {busy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    Skipping…
                  </>
                ) : (
                  'Skip for now'
                )}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmOpen(false)}
                className={cn(
                  'inline-flex h-9 items-center justify-center rounded-lg px-4',
                  'bg-[color:var(--onb-blue)] text-[12px] font-semibold text-white',
                  'transition-opacity hover:opacity-90 disabled:opacity-50',
                )}
              >
                Keep going
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
