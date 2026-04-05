'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { completeTeamOnboarding } from '@/lib/onboardingComplete';
import { OnboardingContainer } from '../../components/OnboardingContainer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2 } from 'lucide-react';

export default function TeamSignupPage() {
  const router = useRouter();
  const { user, convertAnonToReal, registerUser, fetchProfile } = useAuthStore();
  const {
    organizationName,
    industry,
    whatSelling,
    teamSize,
    leadAcquisitionMethods,
    connectionMethod,
    teamComparisonEnabled,
    hatchEnabled,
  } = useOnboardingStore();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If already a real user, skip signup and submit directly
  useEffect(() => {
    if (user && !user.is_anonymous) {
      handleSubmitOnboarding();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmitOnboarding() {
    setLoading(true);
    setError(null);
    try {
      await completeTeamOnboarding({
        organization_name: organizationName,
        industry,
        what_selling: whatSelling,
        team_size: teamSize!,
        lead_acquisition_methods: leadAcquisitionMethods,
        connection_method: connectionMethod || 'manual',
        team_comparison_enabled: teamComparisonEnabled,
        hatch_enabled: hatchEnabled,
      });

      router.replace(hatchEnabled ? '/hatch/admin' : '/home');
    } catch (err: any) {
      setError(err.message || 'Failed to complete onboarding');
      setLoading(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);

    try {
      // If anonymous session exists, convert it. Otherwise register fresh.
      const hasAnonSession = user?.is_anonymous === true;
      const { error: authError } = hasAnonSession
        ? await convertAnonToReal(email, password, fullName)
        : await registerUser(email, password, fullName);
      if (authError) {
        setError(authError.message || 'Failed to create account');
        setLoading(false);
        return;
      }

      // Fetch profile so auth store is up to date
      await fetchProfile();

      // Submit onboarding data to backend
      await handleSubmitOnboarding();
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
      setLoading(false);
    }
  }

  // If user is already real, show loading while auto-submitting
  if (user && !user.is_anonymous) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-card">
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-card">
      <OnboardingContainer>
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Create Your Account
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Save your progress and set up your team.
            </p>
          </div>

          <form onSubmit={handleSignup} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fullName">Full Name</Label>
              <Input
                id="fullName"
                type="text"
                placeholder="John Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Min. 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                minLength={6}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={loading}
                minLength={6}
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
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating account...
                </>
              ) : (
                'Create Account & Continue'
              )}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground dark:text-white">
            Already have an account?{' '}
            <Link
              href="/auth/login"
              className="font-medium text-primary underline underline-offset-2 hover:opacity-90 dark:text-white dark:hover:opacity-90"
            >
              Log in
            </Link>
          </p>
        </div>
      </OnboardingContainer>
    </div>
  );
}
