'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Zap, CheckCircle, XCircle, AlertTriangle } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import {
  validateToken,
  acceptInvitation,
  type ValidateTokenResponse,
} from '@/features/invitations/api';

const ERROR_MESSAGES: Record<string, string> = {
  expired: 'This invitation has expired.',
  revoked: 'This invitation has been revoked.',
  already_accepted: 'This invitation has already been accepted.',
  not_found: 'This invitation link is invalid.',
  max_uses_reached: 'This invite link has reached its maximum uses.',
};

export default function InviteLandingPage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const { user, profile, initialize, initialized } = useAuthStore();

  const [validation, setValidation] = useState<ValidateTokenResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  // Initialize auth
  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  // Validate token on mount
  useEffect(() => {
    async function validate() {
      const result = await validateToken(token);
      if (result.data) {
        setValidation(result.data);
      } else {
        setValidation({ valid: false, error: 'not_found' });
      }
      setLoading(false);
    }
    validate();
  }, [token]);

  const handleAccept = async () => {
    setAccepting(true);
    setAcceptError(null);

    const result = await acceptInvitation(token);
    if (result.error) {
      setAcceptError(result.error);
      setAccepting(false);
      return;
    }

    if (result.data?.success) {
      setAccepted(true);
      // Redirect based on requirements
      setTimeout(() => {
        if (result.data?.requires_personal_setup) {
          router.push('/onboarding/personal-setup');
        } else if (result.data?.requires_hatch) {
          router.push('/hatch');
        } else {
          router.push('/dashboard');
        }
      }, 1500);
    } else {
      setAcceptError(result.data?.message || 'Failed to accept invitation');
      setAccepting(false);
    }
  };

  const handleLoginRedirect = () => {
    router.push(`/auth/login?redirect=/invite/${token}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Invalid token
  if (!validation?.valid) {
    const errorKey = validation?.error || 'not_found';
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center p-6">
        <Card className="w-full max-w-md border-0" variant="elevated">
          <CardHeader className="text-center">
            <XCircle className="w-12 h-12 text-destructive mx-auto mb-2" />
            <CardTitle>Invalid Invitation</CardTitle>
            <CardDescription>
              {ERROR_MESSAGES[errorKey] || 'This invitation link is invalid.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <Button variant="outline" onClick={() => router.push('/home')}>
              Go Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Accepted state
  if (accepted) {
    return (
      <div className="min-h-screen bg-gradient-surface flex items-center justify-center p-6">
        <Card className="w-full max-w-md border-0" variant="elevated">
          <CardHeader className="text-center">
            <CheckCircle className="w-12 h-12 text-success mx-auto mb-2" />
            <CardTitle>Welcome Aboard!</CardTitle>
            <CardDescription>
              You've joined {validation.organization_name}. Redirecting...
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  // Valid token
  const isLoggedIn = !!user;
  const hasOrg = !!profile?.organization_id;

  return (
    <div className="min-h-screen bg-gradient-surface flex items-center justify-center p-6">
      <Card className="w-full max-w-md border-0" variant="elevated">
        <CardHeader className="text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-primary">
              <Zap className="h-5 w-5 text-white" />
            </div>
          </div>
          <CardTitle>You're Invited!</CardTitle>
          <CardDescription>
            {validation.inviter_name
              ? `${validation.inviter_name} invited you to join`
              : 'You have been invited to join'}
          </CardDescription>
          <p className="text-lg font-semibold text-foreground mt-1">
            {validation.organization_name}
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            Role: <span className="capitalize">{validation.role}</span>
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {acceptError && (
            <Alert variant="destructive">
              <AlertDescription>{acceptError}</AlertDescription>
            </Alert>
          )}

          {isLoggedIn && hasOrg && (
            <Alert className="border-warning/30 bg-warning/10">
              <AlertTriangle className="h-4 w-4 text-warning" />
              <AlertDescription>
                You are already part of an organization. You cannot join another.
              </AlertDescription>
            </Alert>
          )}

          {isLoggedIn && !hasOrg && (
            <Button
              variant="gradient"
              className="w-full"
              size="lg"
              onClick={handleAccept}
              disabled={accepting}
            >
              {accepting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Joining...
                </>
              ) : (
                'Accept Invitation'
              )}
            </Button>
          )}

          {!isLoggedIn && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground text-center">
                Sign in or create an account to accept this invitation.
              </p>
              <Button
                variant="gradient"
                className="w-full"
                size="lg"
                onClick={handleLoginRedirect}
              >
                Sign In to Accept
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
