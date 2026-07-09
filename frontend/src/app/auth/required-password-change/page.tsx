'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { userMustChangePassword } from '@/lib/auth/mustChangePassword';
import { resolvePostAuthOnboardingHref } from '@/lib/resolvePostAuthOnboardingHref';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';
import { onbCardShell, onbInputCls, onbStepPrimaryBtn } from '@/app/onboarding/onboardingBlockTheme';
import {
  OnboardingCardFooter,
  OnboardingPageHeader,
} from '@/features/onboarding/onboardingStepChrome';
import { useLoginSplashStore } from '@/store/loginSplashStore';
import { cn } from '@/lib/utils';

function safeRedirectPath(raw: string | null): string | null {
  const r = typeof raw === 'string' ? raw.trim() : '';
  if (!r.startsWith('/') || r.startsWith('//') || r.startsWith('/auth/')) {
    return null;
  }
  return r;
}

function PasswordRule({ met, label }: { met: boolean; label: string }) {
  return (
    <li
      className={cn(
        'flex items-center gap-1.5 text-[11px] transition-colors',
        met ? 'text-[color:var(--onb-blue)]' : 'text-[color:var(--t3)]',
      )}
    >
      <span
        className={cn(
          'inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border',
          met
            ? 'border-[color:color-mix(in_oklab,var(--onb-blue)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--onb-blue)_18%,transparent)]'
            : 'border-[color:var(--line2)] bg-transparent',
        )}
        aria-hidden
      >
        {met ? <ShieldCheck className="size-2.5" /> : null}
      </span>
      {label}
    </li>
  );
}

function RequiredPasswordChangeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = safeRedirectPath(searchParams.get('redirect'));

  const {
    user,
    profile,
    role,
    initialize,
    initialized,
    fetchProfile,
    completeRequiredPasswordChange,
    signOut,
  } = useAuthStore();
  const hideLoginSplash = useLoginSplashStore((s) => s.hide);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();

  const rules = useMemo(
    () => ({
      length: password.length >= 8,
      match: password.length > 0 && password === confirmPassword,
    }),
    [password, confirmPassword],
  );

  const canSubmit = rules.length && rules.match && !loading && !isLocalMode;

  useEffect(() => {
    hideLoginSplash();
  }, [hideLoginSplash]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!initialized) {
        await initialize();
        return;
      }
      await fetchProfile({ force: true });
      if (!cancelled) {
        hideLoginSplash();
        setChecking(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [initialized, initialize, fetchProfile, hideLoginSplash]);

  useEffect(() => {
    if (checking || !initialized) return;
    if (user) return;

    let cancelled = false;
    void (async () => {
      await initialize();
      if (cancelled) return;
      if (useAuthStore.getState().user) return;

      const loginParams = new URLSearchParams();
      const returnPath = redirectTo
        ? `/auth/required-password-change?redirect=${encodeURIComponent(redirectTo)}`
        : '/auth/required-password-change';
      loginParams.set('redirect', returnPath);
      router.replace(`/auth/login?${loginParams.toString()}`);
    })();

    return () => {
      cancelled = true;
    };
  }, [checking, initialized, user, router, redirectTo, initialize]);

  useEffect(() => {
    if (checking || !initialized) return;
    if (!user) return;
    if (!profile) return;
    if (userMustChangePassword(profile, user)) return;

    const roleHome = defaultAppHomeForRole(role);
    const next = resolvePostAuthOnboardingHref({
      redirectFromQuery: redirectTo,
      profile,
      user,
      defaultHomeForRole: roleHome,
      role,
    });
    router.replace(next);
  }, [checking, initialized, user, profile, role, router, redirectTo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!rules.length) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!rules.match) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { error: err } = await completeRequiredPasswordChange(password);
      if (err) {
        setError(err.message || 'Failed to update password.');
        return;
      }

      const st = useAuthStore.getState();
      const roleHome = defaultAppHomeForRole(st.role);
      const next = resolvePostAuthOnboardingHref({
        redirectFromQuery: redirectTo,
        profile: st.profile,
        user: st.user,
        defaultHomeForRole: roleHome,
        role: st.role,
      });
      const loginParams = new URLSearchParams();
      loginParams.set(
        'message',
        'Password updated successfully. Sign in with your new password.',
      );
      loginParams.set('redirect', next);
      await signOut(`/auth/login?${loginParams.toString()}`);
    } finally {
      setLoading(false);
    }
  };

  const userEmail = user?.email?.trim() || '';

  return (
    <div
      className={cn(
        'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]',
        colorSchemeClass,
      )}
      style={onbThemeStyle}
    >
      <div className="mx-auto flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:px-6">
        <div className="flex w-full max-w-[420px] flex-col gap-5">
          <OnboardingPageHeader
            align="center"
            title="Create your password"
            description="Choose a secure password to continue into your workspace."
          />

          <div
            className={cn(
              onbCardShell,
              'overflow-hidden rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.08)]',
            )}
          >
            <div className="px-6 py-6 sm:px-7 sm:py-7">
              {userEmail ? (
                <div className="mb-5 flex items-center gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-3.5 py-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--bg)] text-[color:var(--onb-blue)]">
                    <KeyRound className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                      Signed in as
                    </p>
                    <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{userEmail}</p>
                  </div>
                </div>
              ) : null}

              {isLocalMode ? (
                <div className="mb-4 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-700">
                  Required password change is not available in local development mode.
                </div>
              ) : null}

              {checking ? (
                <div className="flex items-center justify-center py-10">
                  <Loader2 className="size-6 animate-spin text-[color:var(--t2)]" aria-label="Loading" />
                </div>
              ) : (
                <form id="password-change-form" onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="new-password" className="text-[12px] font-medium text-[color:var(--t2)]">
                      New password
                    </label>
                    <div className="relative">
                      <Input
                        id="new-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        disabled={loading || isLocalMode}
                        minLength={8}
                        className={cn(onbInputCls(false), 'h-10 pr-10')}
                      />
                      <button
                        type="button"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[color:var(--t2)] hover:bg-[color:var(--s2)]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="confirm-password" className="text-[12px] font-medium text-[color:var(--t2)]">
                      Confirm password
                    </label>
                    <div className="relative">
                      <Input
                        id="confirm-password"
                        type={showConfirm ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        disabled={loading || isLocalMode}
                        minLength={8}
                        className={cn(onbInputCls(false), 'h-10 pr-10')}
                      />
                      <button
                        type="button"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[color:var(--t2)] hover:bg-[color:var(--s2)]"
                        aria-label={showConfirm ? 'Hide password' : 'Show password'}
                        onClick={() => setShowConfirm((v) => !v)}
                      >
                        {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>

                  <ul className="space-y-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-3 py-2.5">
                    <PasswordRule met={rules.length} label="At least 8 characters" />
                    <PasswordRule met={rules.match} label="Passwords match" />
                  </ul>

                  {error ? (
                    <div className="rounded-md border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-[12px] text-red-600">
                      {error}
                    </div>
                  ) : null}
                </form>
              )}
            </div>

            {!checking ? (
              <OnboardingCardFooter>
                <div className="flex flex-col gap-3">
                  <Button
                    type="submit"
                    form="password-change-form"
                    size="lg"
                    className={cn(onbStepPrimaryBtn, 'w-full rounded-xl')}
                    disabled={!canSubmit}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                        Saving…
                      </>
                    ) : (
                      'Continue'
                    )}
                  </Button>
                  <p className="text-center text-[11px] leading-relaxed text-[color:var(--t3)]">
                    Your password is encrypted and never shared with your team admin.
                  </p>
                </div>
              </OnboardingCardFooter>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RequiredPasswordChangePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-[color:var(--bg)]">
          <Loader2 className="size-8 animate-spin text-[color:var(--t2)]" />
        </div>
      }
    >
      <RequiredPasswordChangeContent />
    </Suspense>
  );
}
