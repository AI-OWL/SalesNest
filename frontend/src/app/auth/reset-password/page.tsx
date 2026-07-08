'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { supabase } from '@/lib/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Zap, Loader2, Trophy, Target, TrendingUp, Info, CheckCircle } from 'lucide-react';

function normalizePasswordInput(password: string): string {
  return password.trim();
}

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { updatePassword, signOut, initialize, initialized } = useAuthStore();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [exchangeError, setExchangeError] = useState<string | null>(null);
  const hasExchanged = useRef(false);

  // 1) Initialize auth. 2) Exchange recovery code or wait for hash/session from email link.
  useEffect(() => {
    if (isLocalMode) {
      setChecking(false);
      return;
    }

    const code = searchParams.get('code');
    const tokenHash = searchParams.get('token_hash');
    const type = searchParams.get('type');

    const run = async () => {
      if (!initialized) {
        await initialize();
        return;
      }

      // Branded reset email: SalesNest link with token_hash (no supabase.co in the URL).
      if (tokenHash && type === 'recovery' && !hasExchanged.current) {
        hasExchanged.current = true;
        const { error: verifyErr } = await supabase.auth.verifyOtp({
          type: 'recovery',
          token_hash: tokenHash,
        });
        if (verifyErr) {
          setExchangeError(verifyErr.message || 'This reset link is invalid or has expired.');
          setChecking(false);
          return;
        }
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          useAuthStore.setState({
            session,
            user: session.user,
            loading: false,
            initialized: true,
          });
        }
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', window.location.pathname);
        }
        setSessionReady(true);
        setChecking(false);
        return;
      }

      // Recovery link from email: exchange code for session so we can call updateUser({ password })
      if (code && type === 'recovery' && !hasExchanged.current) {
        hasExchanged.current = true;
        const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeErr) {
          setExchangeError(exchangeErr.message || 'This reset link is invalid or has expired.');
          setChecking(false);
          return;
        }
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          useAuthStore.setState({
            session,
            user: session.user,
            loading: false,
            initialized: true,
          });
        }
        // Session is set; auth store will get it via onAuthStateChange. Clean URL without reload.
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', window.location.pathname);
        }
        setSessionReady(true);
        setChecking(false);
        return;
      }

      // Callback redirect or hash tokens: wait briefly for the auth session to be ready.
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setSessionReady(true);
          setChecking(false);
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 150));
      }

      setChecking(false);
    };

    void run();
  }, [initialized, initialize, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const next = normalizePasswordInput(password);
    const confirm = normalizePasswordInput(confirmPassword);

    if (next !== confirm) {
      setError('Passwords do not match');
      return;
    }

    if (next.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setLoading(true);

    const { error } = await updatePassword(next);

    if (error) {
      setError(error.message || 'Failed to update password');
      setLoading(false);
    } else {
      setSuccess(true);
      setLoading(false);
      await signOut('/auth/login?message=Password+updated+successfully.+Sign+in+with+your+new+password.');
    }
  };

  return (
    <div className="min-h-screen  flex">
      {/* Left Side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-primary p-12 flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 mb-16">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-card/20 backdrop-blur">
              <Zap className="h-7 w-7 text-white" />
            </div>
            <span className="text-3xl font-bold text-white">SalesNest</span>
          </div>

          <div className="mb-12">
            <h1 className="text-4xl font-bold text-white mb-4">
              Level Up Your Sales Game
            </h1>
            <p className="text-xl text-white/80">
              Train with Hatch, track progress, compete with your team.
            </p>
          </div>

          <div className="space-y-6">
            {[
              { icon: Target, title: "Hatch-Powered Practice", desc: "Train with realistic buyer personas" },
              { icon: TrendingUp, title: "Track Progress", desc: "See your improvement over time" },
              { icon: Trophy, title: "Compete & Win", desc: "Climb the team leaderboard" },
            ].map((feature, index) => (
              <div
                key={feature.title}
                className="flex items-start gap-4 animate-slide-up"
                style={{ animationDelay: `${index * 150}ms` }}
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-card/20">
                  <feature.icon className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h3 className="font-semibold text-white">{feature.title}</h3>
                  <p className="text-white/70">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-8">
          <div>
            <p className="text-3xl font-bold text-white">10K+</p>
            <p className="text-white/70">Sessions completed</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-white">500+</p>
            <p className="text-white/70">Sales reps trained</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-white">23%</p>
            <p className="text-white/70">Avg improvement</p>
          </div>
        </div>
      </div>

      {/* Right Side - Form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md">
          {/* Mobile Logo */}
          <div className="lg:hidden text-center mb-8">
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-primary">
                <Zap className="h-7 w-7 text-white" />
              </div>
              <h1 className="text-3xl font-bold text-gradient-primary">SalesNest</h1>
            </div>
            <p className="text-muted-foreground">Hatch-powered sales training platform</p>
          </div>

          <Card variant="elevated" className="border-0">
            <CardHeader className="text-center pb-2">
              <CardTitle className="text-2xl">Set new password</CardTitle>
              <CardDescription>
                Enter your new password below
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLocalMode && (
                <Alert className="mb-4">
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    Password reset is not available in local development mode.
                  </AlertDescription>
                </Alert>
              )}

              {checking ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : !sessionReady && !isLocalMode ? (
                <div className="text-center space-y-4">
                  <Alert variant="destructive">
                    <AlertDescription>
                      {exchangeError || 'No active session found. The reset link may have expired.'}
                    </AlertDescription>
                  </Alert>
                  <Link
                    href="/auth/forgot-password"
                    className="inline-block text-sm text-primary hover:underline"
                  >
                    Request a new reset link
                  </Link>
                </div>
              ) : success ? (
                <div className="text-center space-y-4">
                  <div className="flex justify-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
                      <CheckCircle className="h-8 w-8 text-success" />
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Your password has been updated. Redirecting to login...
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="new-password">New Password</Label>
                    <Input
                      id="new-password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      disabled={loading || isLocalMode}
                      minLength={8}
                    />
                    <p className="text-xs text-muted-foreground">At least 8 characters</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="confirm-password">Confirm Password</Label>
                    <Input
                      id="confirm-password"
                      type="password"
                      placeholder="••••••••"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      disabled={loading || isLocalMode}
                      minLength={8}
                    />
                  </div>

                  {error && (
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}

                  <Button
                    type="submit"
                    variant="gradient"
                    className="w-full"
                    size="lg"
                    disabled={loading || isLocalMode}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Updating password...
                      </>
                    ) : (
                      'Update Password'
                    )}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
