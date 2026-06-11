'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Grid2x2Plus, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { profileMustChangePassword } from '@/lib/auth/mustChangePassword';
import { resolvePostAuthOnboardingHref } from '@/lib/resolvePostAuthOnboardingHref';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLoginLeft3dTestimonials } from '@/components/ui/auth-login-left-3d';
import { MarketingThemeToggle } from '@/components/theme/MarketingThemeToggle';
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
        met ? 'text-[color:var(--brand)]' : 'text-[color:var(--text-40)]',
      )}
    >
      <span
        className={cn(
          'inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border',
          met
            ? 'border-[color:color-mix(in_oklab,var(--brand)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--brand)_18%,transparent)]'
            : 'border-[color:var(--border)] bg-transparent',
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

  const { user, profile, role, initialize, initialized, fetchProfile, completeRequiredPasswordChange } =
    useAuthStore();
  const hideLoginSplash = useLoginSplashStore((s) => s.hide);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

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
    if (!user) {
      const loginParams = new URLSearchParams();
      if (redirectTo) loginParams.set('redirect', redirectTo);
      router.replace(`/auth/login?${loginParams.toString()}`);
      return;
    }
    if (profile && !profileMustChangePassword(profile)) {
      const roleHome = defaultAppHomeForRole(role);
      const next = resolvePostAuthOnboardingHref({
        redirectFromQuery: redirectTo,
        profile,
        user,
        defaultHomeForRole: roleHome,
        role,
      });
      router.replace(next);
    }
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
    const { error: err } = await completeRequiredPasswordChange(password);
    if (err) {
      setError(err.message || 'Failed to update password.');
      setLoading(false);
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
    router.replace(next);
  };

  const userEmail = user?.email?.trim() || '';

  return (
    <div className="obsidian-cosmos sn-auth-shell h-[100dvh] max-h-[100dvh] overflow-hidden">
      <main className="relative grid h-full min-h-0 grid-rows-1 overflow-hidden lg:grid-cols-2">
        <div className="sn-auth-left relative hidden h-full min-h-0 flex-col border-r border-[color:var(--border)] p-8 lg:flex">
          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[color:var(--cosmos-base)] via-transparent to-[color:color-mix(in_oklab,var(--cosmos-base)_72%,transparent)]" />
          <div className="relative z-20 flex shrink-0 items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-[color:var(--brand)]">
              <Grid2x2Plus className="size-5 text-white" aria-hidden />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-[color:var(--text)]">
              Sales<span className="text-[color:var(--brand)]">Nest</span>
            </span>
          </div>

          <div className="relative z-20 mt-10 max-w-md space-y-4">
            <p className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg3)_80%,transparent)] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--text-subhead)]">
              <KeyRound className="size-3 text-[color:var(--brand)]" aria-hidden />
              Account setup · Step 1
            </p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[color:var(--text)] text-balance">
              Welcome to the team
            </h1>
            <p className="text-sm leading-relaxed text-[color:var(--text-subhead)]">
              Your admin invited you with a temporary password. Pick a personal password now — you&apos;ll
              use it every time you sign in.
            </p>
            <ol className="space-y-2 text-xs text-[color:var(--text-subhead)]">
              <li className="flex items-center gap-2">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand)] text-[10px] font-bold text-white">
                  1
                </span>
                Create your password
              </li>
              <li className="flex items-center gap-2 opacity-70">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-[color:var(--border)] text-[10px] font-semibold">
                  2
                </span>
                Accept your team invite
              </li>
            </ol>
          </div>

          <div className="relative z-[5] min-h-0 flex-1 overflow-hidden">
            <AuthLoginLeft3dTestimonials />
          </div>
        </div>

        <div className="sn-auth-form-surface relative flex min-h-0 flex-col justify-center overflow-hidden p-4 sm:p-5">
          <div className="sn-auth-form-glow pointer-events-none absolute inset-0 -z-10" aria-hidden />

          <div className="absolute right-3 top-3 z-20 sm:right-4 sm:top-4">
            <MarketingThemeToggle modes="light-dark" />
          </div>

          <div className="mx-auto flex min-h-0 w-full max-w-[380px] flex-col justify-center gap-4 pt-10 sm:pt-8 lg:pt-0">
            <div className="flex items-center gap-2 lg:hidden">
              <Grid2x2Plus className="size-5 text-[color:var(--brand)]" aria-hidden />
              <span className="font-display text-base font-bold tracking-tight text-[color:var(--text)]">
                Sales<span className="text-[color:var(--brand)]">Nest</span>
              </span>
            </div>

            <div className="space-y-1">
              <div className="mb-2 flex size-11 items-center justify-center rounded-xl border border-[color:color-mix(in_oklab,var(--brand)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--brand)_12%,transparent)]">
                <KeyRound className="size-5 text-[color:var(--brand)]" aria-hidden />
              </div>
              <h2 className="font-display text-xl font-bold tracking-tight text-[color:var(--text)] sm:text-2xl">
                Create your password
              </h2>
              <p className="text-xs leading-snug text-[color:var(--text-subhead)] sm:text-sm">
                {userEmail
                  ? `Signed in as ${userEmail}. Choose a new password to continue.`
                  : 'Replace the temporary password from your invite email with one only you know.'}
              </p>
            </div>

            {isLocalMode ? (
              <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-50">
                Required password change is not available in local development mode.
              </div>
            ) : null}

            {checking ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="size-6 animate-spin text-[color:var(--text-40)]" aria-label="Loading" />
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="new-password"
                    className="text-[11px] font-medium text-[color:var(--text-subhead)]"
                  >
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
                      className="h-10 border-[color:var(--border)] bg-[color:var(--bg3)] pr-10 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] focus-visible:border-[color:var(--brand)] focus-visible:ring-[color:color-mix(in_oklab,var(--brand)_22%,transparent)] focus-visible:ring-offset-0"
                    />
                    <button
                      type="button"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[color:var(--text-40)] hover:bg-[color:var(--border)] hover:text-[color:var(--text)]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="confirm-password"
                    className="text-[11px] font-medium text-[color:var(--text-subhead)]"
                  >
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
                      className="h-10 border-[color:var(--border)] bg-[color:var(--bg3)] pr-10 text-sm text-[color:var(--text)] placeholder:text-[color:var(--text-40)] hover:border-[color:var(--border-hover)] focus-visible:border-[color:var(--brand)] focus-visible:ring-[color:color-mix(in_oklab,var(--brand)_22%,transparent)] focus-visible:ring-offset-0"
                    />
                    <button
                      type="button"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-[color:var(--text-40)] hover:bg-[color:var(--border)] hover:text-[color:var(--text)]"
                      aria-label={showConfirm ? 'Hide password' : 'Show password'}
                      onClick={() => setShowConfirm((v) => !v)}
                    >
                      {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <ul className="space-y-1 rounded-lg border border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg3)_65%,transparent)] px-3 py-2.5">
                  <PasswordRule met={rules.length} label="At least 8 characters" />
                  <PasswordRule met={rules.match} label="Passwords match" />
                </ul>

                {error ? (
                  <div className="rounded-md border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-red-50">
                    {error}
                  </div>
                ) : null}

                <Button
                  type="submit"
                  size="lg"
                  className="h-10 w-full border-0 bg-[color:var(--brand)] text-sm font-bold text-white hover:bg-[color:var(--brand-hover)] active:brightness-95 disabled:opacity-50"
                  disabled={!canSubmit}
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" aria-hidden />
                      Saving…
                    </>
                  ) : (
                    'Continue to invite'
                  )}
                </Button>

                <p className="text-center text-[10px] leading-snug text-[color:var(--text-40)]">
                  Your password is encrypted and never shared with your team admin.
                </p>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function RequiredPasswordChangePage() {
  return (
    <Suspense
      fallback={
        <div className="obsidian-cosmos flex min-h-[100dvh] items-center justify-center">
          <Loader2 className="size-8 animate-spin text-[color:var(--text-40)]" />
        </div>
      }
    >
      <RequiredPasswordChangeContent />
    </Suspense>
  );
}
