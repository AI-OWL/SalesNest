'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Zap, CheckCircle, XCircle } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import {
  validateToken,
  acceptInvitation,
  type ValidateTokenResponse,
} from '@/features/invitations/api';
import { HatchInviteAcceptSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

const ERROR_MESSAGES: Record<string, string> = {
  expired: 'This invitation has expired.',
  revoked: 'This invitation has been revoked.',
  already_accepted: 'This invitation has already been accepted.',
  not_found: 'This invitation link is invalid.',
  max_uses_reached: 'This invite link has reached its maximum uses.',
};

function roleLabel(role: string | null | undefined): string {
  const normalized = (role || '').toLowerCase();
  if (normalized === 'rep' || normalized === 'salesrep') return 'Sales Rep';
  if (!normalized) return 'Team Member';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function inviteTokenFromParams(tokenParam: string | string[] | undefined): string {
  if (typeof tokenParam === 'string') {
    return decodeURIComponent(tokenParam.trim());
  }
  if (Array.isArray(tokenParam) && tokenParam[0]) {
    return decodeURIComponent(String(tokenParam[0]).trim());
  }
  return '';
}

export default function InviteLandingPage() {
  const params = useParams();
  const router = useRouter();
  const token = inviteTokenFromParams(params.token as string | string[] | undefined);

  const { user, profile, initialize, initialized, signOut } = useAuthStore();

  const [validation, setValidation] = useState<ValidateTokenResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const reconcileAttemptedRef = useRef(false);

  // Initialize auth
  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  // Validate token on mount
  useEffect(() => {
    async function validate() {
      if (!token) {
        setValidation({ valid: false, error: 'not_found' });
        setLoading(false);
        return;
      }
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

  useEffect(() => {
    reconcileAttemptedRef.current = false;
    setReconcileError(null);
  }, [token]);

  // After OAuth, user may already have an org before POST /accept ran — reconcile so the invite row is "accepted"
  useEffect(() => {
    if (loading || !validation?.valid || !initialized || !user || !profile?.organization_id || !token) {
      return;
    }
    const inviteOid = validation.organization_id;
    const profOid = profile.organization_id;
    if (
      inviteOid &&
      profOid &&
      String(inviteOid).toLowerCase() !== String(profOid).toLowerCase()
    ) {
      return;
    }
    if (reconcileAttemptedRef.current) return;
    reconcileAttemptedRef.current = true;
    let cancelled = false;
    (async () => {
      const result = await acceptInvitation(token);
      if (cancelled) return;
      if (result.error || !result.data?.success) {
        setReconcileError(
          result.error ||
            (typeof result.data?.message === 'string' ? result.data.message : null) ||
            'Could not finalize your invitation',
        );
        return;
      }
      router.replace('/home');
    })();
    return () => {
      cancelled = true;
    };
  }, [
    loading,
    validation?.valid,
    validation?.organization_id,
    initialized,
    user,
    profile?.organization_id,
    token,
    router,
  ]);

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
          router.push('/home#rep-course-map');
        } else {
          router.push('/home');
        }
      }, 1500);
    } else {
      setAcceptError(result.data?.message || 'Failed to accept invitation');
      setAccepting(false);
    }
  };

  const handleLoginRedirect = () => {
    const redirect = encodeURIComponent(`/invite/${token}`);
    const message = validation?.email
      ? encodeURIComponent(`Sign in with ${validation.email} to accept your invitation.`)
      : '';
    router.push(`/auth/login?redirect=${redirect}${message ? `&message=${message}` : ''}`);
  };

  if (loading) {
    return <HatchInviteAcceptSkeleton />;
  }

  // Invalid token
  if (!validation?.valid) {
    const errorKey = validation?.error || 'not_found';
    return (
      <div className="min-h-screen  flex items-center justify-center p-6">
        <Card className="w-full max-w-md border-0" variant="elevated">
          <CardHeader className="text-center">
            <XCircle className="w-12 h-12 text-destructive mx-auto mb-2" />
            <CardTitle>Invalid Invitation</CardTitle>
            <CardDescription>
              {ERROR_MESSAGES[errorKey] || 'This invitation link is invalid.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center">
            <Button variant="outline" onClick={() => router.push('/')}>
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
      <div className="min-h-screen  flex items-center justify-center p-6">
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

  // Valid invite but user already belongs to an org (e.g. finished OAuth after joining)
  const isLoggedIn = !!user;
  const hasOrg = !!profile?.organization_id;
  const inviteOrgId = validation?.organization_id;
  const profileOrgId = profile?.organization_id;
  const inviteOrgMismatch =
    validation?.valid &&
    initialized &&
    isLoggedIn &&
    hasOrg &&
    inviteOrgId &&
    profileOrgId &&
    String(inviteOrgId).toLowerCase() !== String(profileOrgId).toLowerCase();

  if (inviteOrgMismatch) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6">
        <Card className="w-full max-w-md border-0" variant="elevated">
          <CardHeader className="text-center">
            <XCircle className="w-12 h-12 text-destructive mx-auto mb-2" />
            <CardTitle>Wrong workspace</CardTitle>
            <CardDescription className="text-left space-y-2">
              <span className="block">
                This invitation is for <strong>{validation.organization_name}</strong>, but you’re already
                signed in to a different workspace. We can’t add you to this team while your account is
                linked to the other one.
              </span>
              <span className="block text-sm text-muted-foreground">
                Try signing out and opening the link again with the Google account that should join this
                team, or ask your admin for help. You can also continue to the workspace you’re already
                using.
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => signOut(`/invite/${token}`)}
            >
              Sign out and try again
            </Button>
            <Button variant="gradient" className="w-full" onClick={() => router.push('/home')}>
              Continue to my current dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (validation?.valid && initialized && isLoggedIn && hasOrg) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6">
        {reconcileError ? (
          <>
            <Alert variant="destructive" className="max-w-md">
              <AlertDescription>{reconcileError}</AlertDescription>
            </Alert>
            <Button variant="outline" onClick={() => router.replace('/home')}>
              Go to dashboard
            </Button>
          </>
        ) : (
          <div className="sn-loading-status">
            <div className="sn-loading-dot" aria-hidden />
            <span className="sn-loading-label">Taking you to your dashboard…</span>
          </div>
        )}
      </div>
    );
  }

  // Valid token — show accept / sign-in
  return (
    <div className="min-h-screen  flex items-center justify-center p-6">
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
            Role: <span>{roleLabel(validation.role)}</span>
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {acceptError && (
            <Alert variant="destructive">
              <AlertDescription>{acceptError}</AlertDescription>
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
                  <span className="sn-sk-circle mr-2 inline-block h-4 w-4 shrink-0" aria-hidden />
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
                Sign in with your invited email to accept this invitation. If this is your first time, use
                “Forgot password” to set your password.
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
