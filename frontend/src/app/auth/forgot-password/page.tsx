'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuthStore, isLocalMode } from '@/store/authStore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Zap, Loader2, Trophy, Target, TrendingUp, ArrowLeft, Mail, Info, UserPlus } from 'lucide-react';

export default function ForgotPasswordPage() {
  const { resetPasswordForEmail, checkEmailExists } = useAuthStore();

  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [noAccountWithEmail, setNoAccountWithEmail] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNoAccountWithEmail(false);

    const emailTrimmed = email.trim();
    const exists = await checkEmailExists(emailTrimmed);

    if (!exists) {
      setNoAccountWithEmail(true);
      setLoading(false);
      return;
    }

    const { error } = await resetPasswordForEmail(emailTrimmed);

    if (error) {
      setError(error.message || 'Failed to send reset email');
      setLoading(false);
    } else {
      setSuccess(true);
      setLoading(false);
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
              <CardTitle className="text-2xl">Reset your password</CardTitle>
              <CardDescription>
                {success
                  ? 'Check your inbox for a reset link'
                  : "Enter your email and we'll send you a reset link"}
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

              {success ? (
                <div className="text-center space-y-4">
                  <div className="flex justify-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/10">
                      <Mail className="h-8 w-8 text-success" />
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    We sent a <strong>SalesNest password reset link</strong> to <strong>{email}</strong>.
                    Check your inbox (sender: SalesNest) and click the link to set a new password.
                  </p>
                </div>
              ) : noAccountWithEmail ? (
                <div className="text-center space-y-4">
                  <Alert variant="destructive">
                    <AlertDescription>
                      There is no account associated with <strong>{email}</strong>. Please sign up to create an account.
                    </AlertDescription>
                  </Alert>
                  <Button variant="gradient" className="w-full" size="lg" asChild>
                    <Link href="/auth/login">
                      <UserPlus className="h-4 w-4 mr-2" />
                      Sign up
                    </Link>
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Already have an account?{' '}
                    <Link href="/auth/login" className="text-primary hover:underline">
                      Back to login
                    </Link>
                    {' · '}
                    <button
                      type="button"
                      onClick={() => setNoAccountWithEmail(false)}
                      className="text-primary hover:underline"
                    >
                      Try another email
                    </button>
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="reset-email">Email</Label>
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      disabled={loading || isLocalMode}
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
                        Sending reset link...
                      </>
                    ) : (
                      'Send Reset Link'
                    )}
                  </Button>
                </form>
              )}

              <div className="mt-6 text-center">
                <Link
                  href="/auth/login"
                  className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to login
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
