'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CheckCircle, XCircle, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAuthStore } from '@/store/authStore';
import { buildInviteSwitchLoginUrl } from '@/lib/auth/inviteAuth';
import { profileMustChangePassword, requiredPasswordChangeHref } from '@/lib/auth/mustChangePassword';
import { REP_WORKSPACE_INTEGRATIONS_PATH } from '@/lib/repWorkspaceIntegrationsOnboarding';
import {
  validateToken,
  acceptInvitation,
  type ValidateTokenResponse,
  type AcceptInvitationResponse,
} from '@/features/invitations/api';
import { InviteWrongWorkspaceCard } from '@/features/invitations/components/InviteWrongWorkspaceCard';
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

function postAcceptDestination(data: Pick<
  AcceptInvitationResponse,
  'requires_personal_setup' | 'requires_hatch'
>): string {
  if (data.requires_personal_setup) return REP_WORKSPACE_INTEGRATIONS_PATH;
  if (data.requires_hatch) return '/home#rep-course-map';
  return '/home';
}

function InviteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[color:var(--bg)] px-4 py-10 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="mb-8 flex items-center gap-2">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[color:var(--blue)]">
          <Zap className="size-5 text-white" aria-hidden />
        </div>
        <span className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">SalesNest</span>
      </div>
      {children}
    </div>
  );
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
  const [postAcceptHref, setPostAcceptHref] = useState<string | null>(null);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const reconcileAttemptedRef = useRef(false);

  useEffect(() => {
    if (!initialized) {
      void initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized || !user || !profile || !token) return;
    if (profileMustChangePassword(profile)) {
      router.replace(requiredPasswordChangeHref(REP_WORKSPACE_INTEGRATIONS_PATH));
    }
  }, [initialized, user, profile, token, router]);

  useEffect(() => {
    if (!accepted || !postAcceptHref) return;

    let cancelled = false;

    const navigate = () => {
      if (cancelled) return;
      router.replace(postAcceptHref);
    };

    const immediate = window.setTimeout(navigate, 600);
    const fallback = window.setTimeout(() => {
      if (cancelled) return;
      if (window.location.pathname.startsWith('/invite/')) {
        window.location.assign(postAcceptHref);
      }
    }, 2500);

    return () => {
      cancelled = true;
      window.clearTimeout(immediate);
      window.clearTimeout(fallback);
    };
  }, [accepted, postAcceptHref, router]);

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
    void validate();
  }, [token]);

  useEffect(() => {
    reconcileAttemptedRef.current = false;
    setReconcileError(null);
  }, [token]);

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
      await useAuthStore.getState().fetchProfile({ force: true });
      setPostAcceptHref(postAcceptDestination(result.data));
      setAccepted(true);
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
      await useAuthStore.getState().fetchProfile({ force: true });
      setPostAcceptHref(postAcceptDestination(result.data));
      setAccepted(true);
    } else {
      setAcceptError(result.data?.message || 'Failed to accept invitation');
      setAccepting(false);
    }
  };

  const handleLoginRedirect = () => {
    const loginUrl = buildInviteSwitchLoginUrl(token, {
      loginHint: validation?.email ?? undefined,
      message: validation?.email
        ? `Sign in with ${validation.email} to accept your invitation.`
        : 'Sign in to accept your invitation.',
    });
    void signOut(loginUrl, { global: true });
  };

  if (loading) {
    return (
      <InviteShell>
        <HatchInviteAcceptSkeleton />
      </InviteShell>
    );
  }

  if (!validation?.valid) {
    const errorKey = validation?.error || 'not_found';
    return (
      <InviteShell>
        <div className="w-full max-w-[400px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-8 text-center">
          <XCircle className="mx-auto size-12 text-[color:var(--r)]" aria-hidden />
          <h1 className="mt-4 text-[20px] font-semibold text-[color:var(--t1)]">Invalid invitation</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">
            {ERROR_MESSAGES[errorKey] || 'This invitation link is invalid.'}
          </p>
          <Button variant="outline" className="mt-6" asChild>
            <Link href="/">Go home</Link>
          </Button>
        </div>
      </InviteShell>
    );
  }

  if (accepted) {
    const continueHref = postAcceptHref ?? '/home';
    return (
      <InviteShell>
        <div className="w-full max-w-[400px] rounded-2xl border border-[color:var(--gb)] bg-[color:var(--gt)] p-8 text-center">
          <CheckCircle className="mx-auto size-12 text-[color:var(--g)]" aria-hidden />
          <h1 className="mt-4 text-[20px] font-semibold text-[color:var(--t1)]">Welcome aboard</h1>
          <p className="mt-2 text-[14px] text-[color:var(--t2)]">
            You&apos;ve joined {validation.organization_name}. Redirecting…
          </p>
          <Button
            variant="gradient"
            className="mt-6 h-11 w-full text-[14px] font-semibold"
            onClick={() => {
              router.replace(continueHref);
              window.setTimeout(() => {
                if (window.location.pathname.startsWith('/invite/')) {
                  window.location.assign(continueHref);
                }
              }, 400);
            }}
          >
            Continue
            <ArrowRight className="ml-1 size-4" aria-hidden />
          </Button>
        </div>
      </InviteShell>
    );
  }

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
      <InviteShell>
        <InviteWrongWorkspaceCard
          inviteToken={token}
          targetOrgName={validation.organization_name || 'this team'}
          inviteEmail={validation.email}
          userEmail={user?.email}
          onJoinWorkspace={handleAccept}
          joining={accepting}
        />
        {acceptError ? (
          <Alert variant="destructive" className="mt-4 max-w-[440px]">
            <AlertDescription>{acceptError}</AlertDescription>
          </Alert>
        ) : null}
      </InviteShell>
    );
  }

  if (validation?.valid && initialized && isLoggedIn && hasOrg) {
    if (reconcileError) {
      return (
        <InviteShell>
          <Alert variant="destructive" className="max-w-md">
            <AlertDescription>{reconcileError}</AlertDescription>
          </Alert>
          <Button variant="outline" className="mt-4" onClick={() => router.replace('/home')}>
            Go to dashboard
          </Button>
        </InviteShell>
      );
    }
    return (
      <InviteShell>
        <HatchInviteAcceptSkeleton />
      </InviteShell>
    );
  }

  return (
    <InviteShell>
      <div className="w-full max-w-[440px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-6 sm:p-8">
        <p className="text-center text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">
          Team invitation
        </p>
        <h1 className="mt-2 text-center text-[24px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
          You&apos;re invited
        </h1>
        <p className="mt-2 text-center text-[14px] text-[color:var(--t2)]">
          {validation.inviter_name
            ? `${validation.inviter_name} invited you to join`
            : 'You have been invited to join'}
        </p>
        <p className="mt-1 text-center text-[18px] font-semibold text-[color:var(--t1)]">
          {validation.organization_name}
        </p>
        <p className="mt-2 text-center text-[13px] text-[color:var(--t3)]">
          Role: <span className="text-[color:var(--t2)]">{roleLabel(validation.role)}</span>
        </p>

        <div className="mt-6 space-y-3">
          {acceptError ? (
            <Alert variant="destructive">
              <AlertDescription>{acceptError}</AlertDescription>
            </Alert>
          ) : null}

          {isLoggedIn && !hasOrg ? (
            <Button
              variant="gradient"
              className="h-11 w-full text-[14px] font-semibold"
              onClick={() => void handleAccept()}
              disabled={accepting}
            >
              {accepting ? 'Joining…' : 'Accept invitation'}
              {!accepting ? <ArrowRight className="ml-1 size-4" aria-hidden /> : null}
            </Button>
          ) : null}

          {!isLoggedIn ? (
            <>
              <p className="text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
                {validation.email
                  ? `Sign in with ${validation.email} to join this workspace.`
                  : 'Sign in to accept this invitation.'}
              </p>
              <Button
                variant="gradient"
                className="h-11 w-full text-[14px] font-semibold"
                onClick={handleLoginRedirect}
              >
                Sign in to accept
                <ArrowRight className="ml-1 size-4" aria-hidden />
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </InviteShell>
  );
}
