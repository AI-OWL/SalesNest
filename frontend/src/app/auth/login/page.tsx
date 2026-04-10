'use client';

/**
 * Login/Signup Page
 *
 * Gamified auth experience with the new brand theme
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Zap, Loader2, ArrowLeft, Flame, Play, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirect');
  const message = searchParams.get('message');
  const { signIn, signUp, signInWithGoogle, signInWithSlack, user, initialize, initialized } = useAuthStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup form state
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [slackLoading, setSlackLoading] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showSignupConfirmPassword, setShowSignupConfirmPassword] = useState(false);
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

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);

    const { error } = await signUp(signupEmail, signupPassword, signupName);

    if (error) {
      setError(error.message || 'Failed to create account');
      setLoading(false);
    } else {
      setSuccess('Account created! Please check your email to verify your account.');
      setLoading(false);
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

  const handleSlackClick = async () => {
    setSlackLoading(true);
    setError(null);
    const { error } = await signInWithSlack(redirectTo || undefined);
    if (error) {
      setError(error.message || 'Could not sign in with Slack');
      setSlackLoading(false);
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-background flex flex-col lg:flex-row">
      {/* Left Side - Branding & Product Preview */}
      <div className="hidden lg:flex lg:w-[45%] lg:h-screen lg:flex-shrink-0 bg-background flex-col p-6 lg:p-8 relative overflow-hidden border-r border-border">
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

        {/* Logo + Hero */}
        <div className="relative z-10 flex-shrink-0">
          <p className="text-4xl font-bold mb-8"><span className="font-extrabold text-foreground">Sales</span><span className="font-medium text-primary">Nest</span></p>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Train smarter. <span className="text-primary">Close more.</span>
          </h1>
          <p className="text-muted-foreground">
            AI roleplay, real-time scoring, and gamified practice — so your team is always getting better.
          </p>
        </div>

        {/* Browser-frame dashboard mockup */}
        <div className="relative z-10 my-6 rounded-2xl border border-border shadow-elevated bg-card overflow-hidden flex-1 min-h-0 flex flex-col">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-surface border-b border-border flex-shrink-0">
            <div className="flex gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-destructive/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-warning/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-success/70" />
            </div>
            <span className="text-[10px] text-muted-foreground ml-2 font-medium">SalesNest</span>
          </div>
          <div className="p-4 space-y-3.5 flex-1 min-h-0 overflow-auto">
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
            <div className="grid grid-cols-[1fr_140px] gap-3">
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
                <div className="bg-surface rounded-lg p-3 space-y-2">
                  <p className="text-[10px] font-semibold text-foreground">Recent Sessions</p>
                  {[
                    { name: 'Sarah Chen', company: 'Acme Corp', score: 92, xp: 500 },
                    { name: 'Mike Ross', company: 'TechFlow', score: 78, xp: 300 },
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
        <div className="relative z-10 flex gap-6 flex-shrink-0 pt-2">
          <div>
            <p className="text-2xl font-bold text-primary">10K+</p>
            <p className="text-xs text-muted-foreground">Sessions completed</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-primary">500+</p>
            <p className="text-xs text-muted-foreground">Sales reps trained</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-primary">23%</p>
            <p className="text-xs text-muted-foreground">Avg improvement</p>
          </div>
        </div>
      </div>

      {/* Right Side - Auth Form */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-4 lg:p-8 overflow-y-auto">
        <div className="w-full max-w-md py-4">
          {/* Mobile Logo */}
          <div className="lg:hidden text-center mb-8">
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary">
                <Zap className="h-7 w-7 text-white" />
              </div>
              <h1 className="text-3xl font-bold text-primary">SalesNest</h1>
            </div>
            <p className="text-muted-foreground">AI-powered sales training platform</p>
          </div>

          {/* Back to home */}
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to home
          </Link>

          {/* Success message (e.g. after password reset) */}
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
                <span className="block mt-2 text-xs opacity-90">
                  Full checklist: repo file <code className="rounded bg-black/30 px-1">docs/AUTH_AWS_SUPABASE.md</code>
                </span>
              </AlertDescription>
            </Alert>
          )}

          {/* Auth Card */}
          <Card variant="elevated" className="border border-border-strong">
            <CardHeader className="text-center pb-1">
              <CardTitle className="text-xl font-semibold">Welcome</CardTitle>
              <CardDescription className="text-muted-foreground text-sm">
                Sign in or create an account with Google, Slack, or email. New to SalesNest?{' '}
                <Link href="/onboarding" className="font-medium text-primary hover:underline underline-offset-2">
                  Get SalesNest free
                </Link>
                .
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {!isLocalMode && (
                <>
                  <div className="space-y-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full h-11 bg-white hover:bg-gray-50 text-gray-700 dark:bg-white dark:hover:bg-gray-100 dark:text-gray-800 border border-gray-300 dark:border-gray-300 shadow-sm font-medium"
                      size="lg"
                      onClick={handleGoogleClick}
                      disabled={googleLoading || loading}
                    >
                      {googleLoading ? (
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-gray-600" />
                      ) : (
                        <svg className="w-5 h-5 mr-3 flex-shrink-0" viewBox="0 0 24 24">
                          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                        </svg>
                      )}
                      {googleLoading ? 'Redirecting...' : 'Continue with Google'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full h-11 bg-white hover:bg-gray-50 text-gray-700 dark:bg-white dark:hover:bg-gray-100 dark:text-gray-800 border border-gray-300 dark:border-gray-300 shadow-sm font-medium"
                      size="lg"
                      onClick={handleSlackClick}
                      disabled={slackLoading || loading}
                    >
                      {slackLoading ? (
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-gray-600" />
                      ) : (
                        <svg className="w-5 h-5 mr-3 flex-shrink-0" viewBox="0 0 24 24">
                          <path fill="#E01E5A" d="M5.042 15.165H2.522a2.528 2.528 0 0 1-2.52-2.523 2.527 2.527 0 0 1 2.52-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.521-2.523 2.526 2.526 0 0 1 2.521-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
                        </svg>
                      )}
                      {slackLoading ? 'Redirecting...' : 'Continue with Slack'}
                    </Button>
                  </div>
                  <div className="relative my-5">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center">
                      <span className="bg-card px-3 text-xs text-muted-foreground">or with email</span>
                    </div>
                  </div>
                </>
              )}
              <Tabs defaultValue="login" className="w-full">
                <TabsList
                  className={cn(
                    'grid h-11 w-full grid-cols-2 gap-1 rounded-full p-1',
                    'border border-border bg-muted/80',
                    'dark:bg-muted/20 dark:border-border/80',
                  )}
                >
                  <TabsTrigger
                    value="login"
                    className={cn(
                      'rounded-full border-0 text-sm font-semibold shadow-none transition-all duration-200',
                      'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0',
                      /* Inactive: readable in light + dark */
                      'data-[state=inactive]:text-muted-foreground',
                      'data-[state=inactive]:hover:bg-background/60 data-[state=inactive]:hover:text-foreground',
                      'dark:data-[state=inactive]:text-muted-foreground/85',
                      'dark:data-[state=inactive]:hover:bg-muted/40 dark:data-[state=inactive]:hover:text-foreground',
                      /* Active: neutral elevation (overrides TabsTrigger primary shadow-soft) */
                      'data-[state=active]:bg-background data-[state=active]:text-foreground',
                      'data-[state=active]:shadow-[0_1px_2px_rgb(15_23_42/0.08)] data-[state=active]:ring-1 data-[state=active]:ring-border/70',
                      'dark:data-[state=active]:bg-card dark:data-[state=active]:text-foreground',
                      'dark:data-[state=active]:shadow-[0_1px_4px_rgb(0_0_0/0.5)] dark:data-[state=active]:ring-border/60',
                    )}
                  >
                    Sign in
                  </TabsTrigger>
                  <TabsTrigger
                    value="signup"
                    className={cn(
                      'rounded-full border-0 text-sm font-semibold shadow-none transition-all duration-200',
                      'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0',
                      'data-[state=inactive]:text-muted-foreground',
                      'data-[state=inactive]:hover:bg-background/60 data-[state=inactive]:hover:text-foreground',
                      'dark:data-[state=inactive]:text-muted-foreground/85',
                      'dark:data-[state=inactive]:hover:bg-muted/40 dark:data-[state=inactive]:hover:text-foreground',
                      'data-[state=active]:bg-background data-[state=active]:text-foreground',
                      'data-[state=active]:shadow-[0_1px_2px_rgb(15_23_42/0.08)] data-[state=active]:ring-1 data-[state=active]:ring-border/70',
                      'dark:data-[state=active]:bg-card dark:data-[state=active]:text-foreground',
                      'dark:data-[state=active]:shadow-[0_1px_4px_rgb(0_0_0/0.5)] dark:data-[state=active]:ring-border/60',
                    )}
                  >
                    Create account
                  </TabsTrigger>
                </TabsList>

                {/* Login Tab */}
                <TabsContent value="login" className="mt-5">
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="login-email">Email</Label>
                      <Input
                        id="login-email"
                        type="email"
                        placeholder="you@example.com"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                        disabled={loading}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="login-password">Password</Label>
                      <div className="relative">
                        <Input
                          id="login-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          required
                          disabled={loading}
                          className="pr-10"
                          autoComplete="current-password"
                        />
                        <button
                          type="button"
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showLoginPassword}
                          onClick={() => setShowLoginPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground disabled:pointer-events-none"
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

                    <div className="text-right">
                      <Link
                        href="/auth/forgot-password"
                        className="text-sm text-muted-foreground hover:text-primary transition-colors"
                      >
                        Forgot password?
                      </Link>
                    </div>

                    {error && (
                      <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                      </Alert>
                    )}

                    <Button
                      type="submit"
                      variant="default"
                      className="w-full shadow-btn-3d translate-y-0 hover:shadow-btn-3d hover:-translate-y-0.5 hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[3px] transition-all duration-100"
                      size="lg"
                      disabled={loading}
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Signing in...
                        </>
                      ) : (
                        'Sign In'
                      )}
                    </Button>
                  </form>
                </TabsContent>

                {/* Signup Tab */}
                <TabsContent value="signup" className="mt-5">
                  <form onSubmit={handleSignup} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="signup-name">Full Name</Label>
                      <Input
                        id="signup-name"
                        type="text"
                        placeholder="John Doe"
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        required
                        disabled={loading}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="signup-email">Email</Label>
                      <Input
                        id="signup-email"
                        type="email"
                        placeholder="you@example.com"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        required
                        disabled={loading}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="signup-password">Password</Label>
                      <div className="relative">
                        <Input
                          id="signup-password"
                          type={showSignupPassword ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={signupPassword}
                          onChange={(e) => setSignupPassword(e.target.value)}
                          required
                          disabled={loading}
                          minLength={6}
                          className="pr-10"
                          autoComplete="new-password"
                        />
                        <button
                          type="button"
                          aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                          aria-pressed={showSignupPassword}
                          onClick={() => setShowSignupPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground disabled:pointer-events-none"
                          disabled={loading}
                        >
                          {showSignupPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden />
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground">At least 6 characters</p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="signup-confirm-password">Confirm Password</Label>
                      <div className="relative">
                        <Input
                          id="signup-confirm-password"
                          type={showSignupConfirmPassword ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={signupConfirmPassword}
                          onChange={(e) => setSignupConfirmPassword(e.target.value)}
                          required
                          disabled={loading}
                          minLength={6}
                          className="pr-10"
                          autoComplete="new-password"
                        />
                        <button
                          type="button"
                          aria-label={showSignupConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          aria-pressed={showSignupConfirmPassword}
                          onClick={() => setShowSignupConfirmPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground disabled:pointer-events-none"
                          disabled={loading}
                        >
                          {showSignupConfirmPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden />
                          )}
                        </button>
                      </div>
                    </div>

                    {error && (
                      <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                      </Alert>
                    )}

                    {success && (
                      <Alert className="bg-success/10 border-success/30">
                        <AlertDescription className="text-success">{success}</AlertDescription>
                      </Alert>
                    )}

                    <Button
                      type="submit"
                      variant="default"
                      className="w-full shadow-btn-3d translate-y-0 hover:shadow-btn-3d hover:-translate-y-0.5 hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[3px] transition-all duration-100"
                      size="lg"
                      disabled={loading}
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Creating account...
                        </>
                      ) : (
                        'Create Account'
                      )}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Footer */}
          <p className="text-center text-[11px] text-muted-foreground/90 mt-6">
            By continuing, you agree to our Terms of Service and Privacy Policy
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
