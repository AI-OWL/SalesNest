'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { validateToken, acceptInvitation } from '@/features/invitations/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { AlertCircle, CheckCircle, Clock } from 'lucide-react';

type InviteState =
  | { status: 'loading' }
  | { status: 'invalid' }
  | { status: 'expired' }
  | {
      status: 'valid';
      email: string;
      organizationName: string;
      role: string;
    };

export default function InvitePage() {
  const params = useParams();
  const router = useRouter();
  const { user, initialized, initialize } = useAuthStore();
  const token = params.token as string;

  const [state, setState] = useState<InviteState>({ status: 'loading' });
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    async function validate() {
      try {
        const { data: result, error } = await validateToken(token);
        if (error || !result || !result.valid) {
          const isExpired = result?.error?.toLowerCase().includes('expired');
          setState(isExpired ? { status: 'expired' } : { status: 'invalid' });
          return;
        }
        setState({
          status: 'valid',
          email: result.email || '',
          organizationName: result.organization_name || '',
          role: result.role || 'rep',
        });
      } catch {
        setState({ status: 'invalid' });
      }
    }
    validate();
  }, [token]);

  async function handleAccept() {
    setAccepting(true);
    setError(null);
    try {
      const { data, error: acceptError } = await acceptInvitation(token);
      if (acceptError || !data?.success) {
        throw new Error(acceptError || 'Failed to accept invitation');
      }
      const { fetchProfile } = useAuthStore.getState();
      await fetchProfile();
      router.replace('/home');
    } catch (err: any) {
      setError(err.message || 'Failed to accept invitation');
    } finally {
      setAccepting(false);
    }
  }

  if (state.status === 'loading') {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-muted-foreground/30 border-t-emerald-500" />
      </div>
    );
  }

  if (state.status === 'invalid') {
    return (
      <Card className="w-full max-w-md mx-auto">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-3">
            <AlertCircle className="h-10 w-10 text-destructive" />
          </div>
          <CardTitle>Invalid Invitation</CardTitle>
          <CardDescription>
            This invitation link is invalid or has already been used.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          <Button onClick={() => router.replace('/auth/login')}>
            Go to Login
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (state.status === 'expired') {
    return (
      <Card className="w-full max-w-md mx-auto">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-3">
            <Clock className="h-10 w-10 text-warning" />
          </div>
          <CardTitle>Invitation Expired</CardTitle>
          <CardDescription>
            This invitation has expired. Please ask your team admin to send a new
            one.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center">
          <Button onClick={() => router.replace('/auth/login')}>
            Go to Login
          </Button>
        </CardContent>
      </Card>
    );
  }

  // Valid invitation
  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="text-center">
        <div className="flex justify-center mb-3">
          <CheckCircle className="h-10 w-10 text-success" />
        </div>
        <CardTitle>You&apos;re Invited!</CardTitle>
        <CardDescription>
          You&apos;ve been invited to join{' '}
          <span className="font-semibold text-foreground">
            {state.organizationName}
          </span>{' '}
          as a <span className="font-semibold text-foreground">{state.role}</span>
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-sm text-destructive text-center">{error}</p>}

        {user ? (
          <Button
            onClick={handleAccept}
            disabled={accepting}
            className="w-full"
            size="lg"
          >
            {accepting ? 'Joining...' : 'Accept & Join Team'}
          </Button>
        ) : (
          <div className="space-y-2">
            <Button
              onClick={() =>
                router.push(
                  `/auth/signup?returnTo=${encodeURIComponent(`/onboarding/invite/${token}`)}`
                )
              }
              className="w-full"
              size="lg"
            >
              Sign Up to Join
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  `/auth/login?returnTo=${encodeURIComponent(`/onboarding/invite/${token}`)}`
                )
              }
              className="w-full"
            >
              Already have an account? Log In
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
