'use client';

/**
 * Login/Signup Page
 *
 * Gamified auth experience with the new brand theme
 */

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Zap, Loader2, ArrowLeft, Flame, Play, ChevronRight } from 'lucide-react';

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirect');
  const message = searchParams.get('message');
  const { signIn, signUp, user, initialize, initialized } = useAuthStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Signup form state
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupName, setSignupName] = useState('');

  // Initialize auth on mount
  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);



  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { error } = await signIn(loginEmail, loginPassword);

    if (error) {
      setError(error.message || 'Failed to sign in');
      setLoading(false);
    } else {
      router.push(redirectTo || '/home');
  }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    const { error } = await signUp(signupEmail, signupPassword, signupName);

    if (error) {
      setError(error.message || 'Failed to create account');
      setLoading(false);
    } else {
      setSuccess('Account created! Please check your email to verify your account.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left Side - Branding & Product Preview */}
      <div className="hidden lg:flex lg:w-[45%] bg-background p-10 flex-col justify-between relative overflow-hidden border-r border-border">
        {/* Grid pattern overlay */}
        <div className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: 'linear-gradient(hsl(var(--border) / 0.3) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border) / 0.3) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
            mask: 'radial-gradient(ellipse 70% 50% at 50% 50%, black, transparent)',
            WebkitMask: 'radial-gradient(ellipse 70% 50% at 50% 50%, black, transparent)',
          }} />
        {/* Decorative glow — teal accent only */}
        <div className="absolute -bottom-20 -right-20 w-[500px] h-[500px] rounded-full opacity-[0.07] pointer-events-none blur-3xl"
          style={{ background: 'radial-gradient(circle, hsl(var(--accent)) 0%, transparent 70%)' }} />

        {/* Logo + Hero */}
        <div className="relative z-10">
          <p className="text-4xl font-bold mb-8"><span className="font-extrabold text-foreground">Sales</span><span className="font-medium text-primary">Nest</span></p>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Train smarter. <span className="text-primary">Close more.</span>
          </h1>
          <p className="text-muted-foreground">
            AI roleplay, real-time scoring, and gamified practice — so your team is always getting better.
          </p>
        </div>

        {/* Browser-frame dashboard mockup */}
        <div className="relative z-10 my-6 rounded-2xl border border-border shadow-elevated bg-card overflow-hidden">
          {/* Browser chrome bar */}
          <div className="flex items-center gap-2 px-4 py-2.5 bg-surface border-b border-border">
            <div className="flex gap-1.5">
              <div className="w-2.5 h-2.5 rounded-full bg-destructive/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-warning/70" />
              <div className="w-2.5 h-2.5 rounded-full bg-success/70" />
            </div>
            <span className="text-[10px] text-muted-foreground ml-2 font-medium">SalesNest</span>
          </div>
          {/* Dashboard content */}
          <div className="p-4 space-y-3.5">
            {/* Header */}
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
            {/* XP Progress */}
            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[9px] text-muted-foreground font-medium">Level Progress</span>
                <span className="text-[9px] text-muted-foreground font-medium">1,200 / 2,000 XP</span>
              </div>
              <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden">
                <div className="h-full w-3/5 bg-accent rounded-full" />
              </div>
            </div>
            {/* Two-column grid */}
            <div className="grid grid-cols-[1fr_140px] gap-3">
              {/* Left */}
              <div className="space-y-3">
                {/* Start Training */}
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
                {/* Recent Sessions */}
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
              {/* Right sidebar */}
              <div className="space-y-3">
                {/* Streak Week */}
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
                {/* Quick Stats */}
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
        <div className="relative z-10 flex gap-6">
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
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md">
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

          {/* Auth Card */}
          <Card variant="elevated" className="border border-border-strong">
            <CardHeader className="text-center pb-2">
              <div className="flex justify-center mb-3">
                <div className="w-16 h-1 rounded-full bg-primary" />
              </div>
              <CardTitle className="text-2xl">Welcome</CardTitle>
              <CardDescription>Sign in to your account or create a new one</CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="login" className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-6 bg-transparent p-0 h-auto gap-3">
                  <TabsTrigger value="login" className="rounded-xl py-2.5 text-sm font-semibold bg-card shadow-card-3d data-[state=active]:shadow-card-3d data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=inactive]:opacity-60 hover:bg-card hover:opacity-100 transition-all duration-100 active:shadow-card-3d-active active:translate-y-[3px]">Login</TabsTrigger>
                  <TabsTrigger value="signup" className="rounded-xl py-2.5 text-sm font-semibold bg-card shadow-card-3d data-[state=active]:shadow-card-3d data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=inactive]:opacity-60 hover:bg-card hover:opacity-100 transition-all duration-100 active:shadow-card-3d-active active:translate-y-[3px]">Sign Up</TabsTrigger>
                </TabsList>

                {/* Login Tab */}
                <TabsContent value="login">
                  <form onSubmit={handleLogin} className="space-y-5">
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
                      <Input
                        id="login-password"
                        type="password"
                        placeholder="••••••••"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                        disabled={loading}
                      />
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
                <TabsContent value="signup">
                  <form onSubmit={handleSignup} className="space-y-5">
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
                      <Input
                        id="signup-password"
                        type="password"
                        placeholder="••••••••"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        required
                        disabled={loading}
                        minLength={6}
                      />
                      <p className="text-xs text-muted-foreground">At least 6 characters</p>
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
          <p className="text-center text-xs text-muted-foreground mt-8">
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
