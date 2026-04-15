'use client';

/**
 * Sign-in page — Google OAuth and email. New accounts are created via onboarding.
 */

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Zap,
  Loader2,
  ArrowLeft,
  Flame,
  Play,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirect');
  const message = searchParams.get('message');
  const { signIn, signInWithGoogle, initialize, initialized } = useAuthStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [googleLoading, setGoogleLoading] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  /** Set when NEXT_PUBLIC_SITE_URL (Docker/GitHub) ≠ browser origin — causes Supabase → wrong host → bad_oauth_state */
  const [authOriginMismatch, setAuthOriginMismatch] = useState<string | null>(null);

  // Initialize auth on mount
  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    if (isLocalMode) return;
    const configured =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '').trim() ||
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '').trim();
    const live = window.location.origin;
    const h = window.location.hostname;
    // Short hex hostnames (e.g. 6693644abcf0) are usually Docker container IDs — not DNS-resolvable.
    const dockerLikeHost =
      /^[0-9a-f]{12}$/i.test(h) ||
      (/^[0-9a-f]{8,16}$/i.test(h) && !h.includes('.'));

    if (dockerLikeHost && !configured) {
      setAuthOriginMismatch(
        `You opened this app using an internal Docker hostname (“${h}”), which the browser cannot use for Google login. ` +
          `Open your real public URL in the address bar (for example https://salesnest.org/auth/login), not the container host. ` +
          `Also redeploy the frontend so the image is built with GitHub Variables FRONTEND_PUBLIC_URL and API_PUBLIC_URL set to that same public URL.`
      );
      return;
    }

    if (!configured) return;
    if (configured !== live) {
      setAuthOriginMismatch(
        `This deployment was built for “${configured}”, but you are on “${live}”. ` +
          `OAuth often ends on the wrong domain (bad_oauth_state). Fix: set GitHub variable FRONTEND_PUBLIC_URL to your real URL (e.g. ${live}), redeploy the frontend, ` +
          `and in Supabase → Authentication → URL Configuration set Site URL to ${live} and add Redirect URL ${live}/**.`
      );
    }
  }, []);



  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await signIn(loginEmail, loginPassword);

    if (error) {
      setError(error.message || 'Failed to sign in');
      setLoading(false);
    } else {
      // Reset animation flag so welcome sequence plays on this new login
      try {
        sessionStorage.removeItem('sn-login-anim-played');
      } catch {
        /* ignore */
      }
      router.push(redirectTo || '/home');
    }
  };

  const handleGoogleClick = async () => {
    setGoogleLoading(true);
    setError(null);
    const { error } = await signInWithGoogle(redirectTo || undefined);
    if (error) {
      setError(error.message || 'Could not sign in with Google');
      setGoogleLoading(false);
    }
  };

  return (
    <div className="grid min-h-0 h-[100dvh] max-h-[100dvh] w-full grid-cols-1 overflow-y-auto bg-background lg:grid-cols-2 lg:overflow-hidden">
      {/* Left — brand + preview (50% on large screens, fits viewport) */}
      <div className="relative hidden min-h-0 overflow-hidden border-border lg:flex lg:flex-col lg:border-r">
        {/* Grid pattern overlay */}
        <div className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: 'linear-gradient(hsl(var(--border) / 0.3) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border) / 0.3) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
            mask: 'radial-gradient(ellipse 70% 50% at 50% 50%, black, transparent)',
            WebkitMask: 'radial-gradient(ellipse 70% 50% at 50% 50%, black, transparent)',
          }} />
        <div className="absolute -bottom-20 -right-20 w-[500px] h-[500px] rounded-full opacity-[0.07] pointer-events-none blur-3xl"
          style={{ background: 'radial-gradient(circle, hsl(var(--accent)) 0%, transparent 70%)' }} />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col px-6 py-5 lg:px-8 lg:py-6">
        {/* Logo + Hero */}
        <div className="relative z-10 flex-shrink-0">
          <p className="mb-4 text-3xl font-bold lg:mb-5 lg:text-4xl">
            <span className="font-extrabold text-foreground">Sales</span>
            <span className="font-medium text-primary">Nest</span>
          </p>
          <h1 className="mb-1.5 text-2xl font-bold leading-tight text-foreground lg:text-3xl">
            Train smarter. <span className="text-primary">Close more.</span>
          </h1>
          <p className="max-w-xl text-sm leading-snug text-muted-foreground lg:text-[0.9375rem]">
            AI roleplay, scoring, and practice—built for revenue teams.
          </p>
        </div>

        {/* Browser-frame dashboard mockup */}
        <div className="relative z-10 my-4 min-h-0 flex-1 rounded-xl border border-border bg-card shadow-elevated flex flex-col overflow-hidden lg:my-5">
          <div className="flex flex-shrink-0 items-center gap-2 border-b border-border bg-surface px-3 py-2">
            <div className="flex gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-destructive/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-warning/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-success/70" />
            </div>
            <span className="ml-2 text-[10px] font-medium text-muted-foreground">SalesNest</span>
          </div>
          <div className="min-h-0 flex-1 space-y-2.5 overflow-hidden p-3 lg:space-y-3 lg:p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-foreground">Welcome back, Alex</p>
                <p className="text-[10px] text-muted-foreground">Every conversation makes you better.</p>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-1 bg-streak/15 text-streak rounded-full px-2 py-0.5">
                  <Flame className="h-3 w-3" />
                  <span className="text-[10px] font-bold">5</span>
                </div>
                <div className="bg-accent/15 text-accent rounded-full px-2 py-0.5">
                  <span className="text-[10px] font-bold">4,200 XP</span>
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[9px] text-muted-foreground font-medium">Level Progress</span>
                <span className="text-[9px] text-muted-foreground font-medium">1,200 / 2,000 XP</span>
              </div>
              <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden">
                <div className="h-full w-3/5 bg-accent rounded-full" />
              </div>
            </div>
            <div className="grid min-h-0 grid-cols-[1fr_minmax(0,7.5rem)] gap-2 lg:grid-cols-[1fr_140px] lg:gap-3">
              <div className="space-y-3">
                <div className="bg-primary rounded-lg p-3 flex items-center gap-2.5 shadow-btn-3d">
                  <div className="h-8 w-8 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                    <Play className="h-4 w-4 text-white fill-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-white">Start Training</p>
                    <p className="text-[9px] text-white/70">AI practice or train on real leads</p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-white/60 flex-shrink-0" />
                </div>
                <div className="space-y-1.5 rounded-lg bg-surface p-2.5 lg:space-y-2 lg:p-3">
                  <p className="text-[10px] font-semibold text-foreground">Recent Sessions</p>
                  {[
                    { name: 'Sarah Chen', company: 'Acme Corp', score: 92, xp: 500 },
                  ].map((s) => (
                    <div key={s.name} className="flex items-center gap-2">
                      <div className="h-6 w-6 rounded-full bg-muted flex items-center justify-center text-[9px] font-bold text-muted-foreground flex-shrink-0">
                        {s.name[0]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[10px] font-medium text-foreground truncate">{s.name}</p>
                        <p className="text-[8px] text-muted-foreground">{s.company}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-[10px] font-bold text-foreground">{s.score}%</p>
                        <p className="text-[8px] text-accent font-medium">+{s.xp} XP</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-3">
                <div className="bg-surface rounded-lg p-2.5 space-y-1.5">
                  <div className="flex items-center gap-1">
                    <Flame className="h-3 w-3 text-streak" />
                    <p className="text-[10px] font-semibold text-foreground">Streak Week</p>
                  </div>
                  <div className="flex justify-between gap-0.5">
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, i) => (
                      <div
                        key={day + i}
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[7px] font-bold ${
                          i < 5 ? 'bg-mastery text-white' : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {day}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-surface rounded-lg p-2.5 space-y-1.5">
                  <p className="text-[10px] font-semibold text-foreground">Quick Stats</p>
                  <div className="grid grid-cols-3 gap-1 text-center">
                    <div>
                      <p className="text-xs font-bold text-foreground">24</p>
                      <p className="text-[7px] text-muted-foreground">Sessions</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-foreground">87%</p>
                      <p className="text-[7px] text-muted-foreground">Avg Score</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-accent">#3</p>
                      <p className="text-[7px] text-muted-foreground">Rank</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stats bar */}
        <div className="relative z-10 mt-3 flex flex-shrink-0 gap-4 pt-1 lg:mt-4 lg:gap-6 lg:pt-2">
          <div>
            <p className="text-xl font-bold text-primary lg:text-2xl">10K+</p>
            <p className="text-[11px] text-muted-foreground lg:text-xs">Sessions completed</p>
          </div>
          <div>
            <p className="text-xl font-bold text-primary lg:text-2xl">500+</p>
            <p className="text-[11px] text-muted-foreground lg:text-xs">Sales reps trained</p>
          </div>
          <div>
            <p className="text-xl font-bold text-primary lg:text-2xl">23%</p>
            <p className="text-[11px] text-muted-foreground lg:text-xs">Avg improvement</p>
          </div>
        </div>
        </div>
      </div>

      {/* Right — sign-in (50% width, uses full column; desktop: no scroll) */}
      <div className="relative flex min-h-[100dvh] flex-col items-stretch justify-center px-5 py-8 sm:px-8 lg:min-h-0 lg:h-full lg:max-h-[100dvh] lg:justify-center lg:overflow-hidden lg:px-10 xl:px-14 2xl:px-16">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_85%_55%_at_50%_-10%,hsl(var(--primary)/0.07),transparent_58%)]"
          aria-hidden
        />
        <div className="relative z-10 mx-auto w-full max-w-2xl lg:max-w-none">
          {/* Mobile brand */}
          <div className="mb-8 text-center lg:hidden">
            <div className="mb-4 flex items-center justify-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary shadow-lg shadow-primary/25">
                <Zap className="h-7 w-7 text-white" />
              </div>
              <span className="text-2xl font-bold">
                <span className="text-foreground">Sales</span>
                <span className="text-primary">Nest</span>
              </span>
            </div>
            <p className="text-sm text-muted-foreground">AI-powered sales training and coaching</p>
          </div>

          <Link
            href="/"
            className="group mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
            Back to home
          </Link>

          <header className="mb-6 space-y-2 text-balance sm:text-left">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Sign in</p>
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl sm:leading-snug">
              Access your workspace
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Pick up AI practice, Training Hub, and Hatch where you left off.
            </p>
            {isLocalMode && (
              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                Local development: use email and password only (OAuth disabled).
              </p>
            )}
          </header>

          {message && (
            <Alert className="mb-4 bg-success/10 border-success/30">
              <AlertDescription className="text-success">{message}</AlertDescription>
            </Alert>
          )}
          {searchParams.get('error') && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{searchParams.get('error')}</AlertDescription>
            </Alert>
          )}
          {authOriginMismatch && (
            <Alert variant="destructive" className="mb-4 border-amber-500/50 bg-amber-500/10">
              <AlertDescription className="text-amber-200 text-sm leading-relaxed">
                {authOriginMismatch}
                <span className="mt-2 block text-xs opacity-90">
                  Full checklist: repo file{' '}
                  <code className="rounded bg-black/30 px-1">docs/AUTH_AWS_SUPABASE.md</code>
                </span>
              </AlertDescription>
            </Alert>
          )}

          {/* Form only: modest inset vs full column; keep header / onboarding strip / legal unchanged */}
          <div className="mx-auto w-full max-w-lg">
          <Card className="overflow-hidden rounded-2xl border border-border/80 bg-card/95 shadow-xl shadow-black/10 backdrop-blur-sm dark:border-border/60 dark:bg-card/90">
            <CardHeader className="space-y-1 border-b border-border/40 bg-muted/25 px-4 pb-3 pt-4 sm:px-5">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Lock className="h-3.5 w-3.5" aria-hidden />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <CardTitle className="text-left text-sm font-semibold leading-tight sm:text-base">Secure sign-in</CardTitle>
                  <CardDescription className="text-left text-xs leading-snug text-muted-foreground sm:text-sm">
                    {!isLocalMode ? (
                      <>
                        Google or work email. Encrypted in transit; never shared with other users.
                      </>
                    ) : (
                      'Use your local dev email and password.'
                    )}
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 px-4 pb-5 pt-4 sm:px-5 sm:pb-5">
              {!isLocalMode && (
                <>
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 w-full rounded-xl border border-gray-300 bg-white text-[15px] font-medium text-gray-800 shadow-sm hover:bg-gray-50 dark:border-gray-300 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100"
                      onClick={handleGoogleClick}
                      disabled={googleLoading || loading}
                    >
                      {googleLoading ? (
                        <Loader2 className="mr-2 h-5 w-5 shrink-0 animate-spin text-gray-600" />
                      ) : (
                        <svg className="mr-3 h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden>
                          <path
                            fill="#4285F4"
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          />
                        </svg>
                      )}
                      {googleLoading ? 'Redirecting…' : 'Continue with Google'}
                    </Button>
                  </div>
                  <div className="relative py-1">
                    <div className="absolute inset-0 flex items-center" aria-hidden>
                      <span className="w-full border-t border-border/80" />
                    </div>
                    <div className="relative flex justify-center text-xs">
                      <span className="bg-card px-3 font-medium text-muted-foreground">Or use work email</span>
                    </div>
                  </div>
                </>
              )}

              <form onSubmit={handleLogin} className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor="login-email" className="text-sm font-medium">
                    Work email
                  </Label>
                  <Input
                    id="login-email"
                    type="email"
                    placeholder="name@company.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    required
                    disabled={loading}
                    autoComplete="email"
                    className="h-11"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="login-password" className="text-sm font-medium">
                      Password
                    </Label>
                    <Link
                      href="/auth/forgot-password"
                      className="text-xs font-medium text-primary hover:underline hover:underline-offset-4"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      placeholder="Enter your password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required
                      disabled={loading}
                      className="h-11 pr-10"
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showLoginPassword}
                      onClick={() => setShowLoginPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none"
                      disabled={loading}
                    >
                      {showLoginPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <Alert variant="destructive" className="border-destructive/60">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                <Button
                  type="submit"
                  variant="default"
                  className="h-11 w-full text-base font-semibold shadow-btn-3d transition-all duration-100 hover:shadow-btn-3d hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[2px]"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in…
                    </>
                  ) : (
                    'Sign in'
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
          </div>

          <div className="mt-5 flex flex-col gap-2 rounded-xl border border-border/60 bg-muted/25 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-3.5">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">New here?</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                Onboarding sets your vertical and goals—free to start.
              </p>
            </div>
            <Link
              href="/onboarding"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/15"
            >
              Start onboarding
              <ChevronRight className="ml-0.5 h-4 w-4" aria-hidden />
            </Link>
          </div>

          <p className="mt-6 text-center text-[11px] leading-relaxed text-muted-foreground/90 lg:mt-8">
            By continuing, you agree to our{' '}
            <span className="underline decoration-border/80 underline-offset-2">Terms of Service</span>
            {' · '}
            <span className="underline decoration-border/80 underline-offset-2">Privacy Policy</span>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin" /></div>}>
      <LoginPageContent />
    </Suspense>
  );
}
