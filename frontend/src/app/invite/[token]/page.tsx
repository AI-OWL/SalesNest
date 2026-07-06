'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CheckCircle, LogOut, Mail, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { useAuthStore } from '@/store/authStore';
import {
  buildInviteAcceptLoginUrl,
  buildInviteSwitchLoginUrl,
  clearInviteAcceptStarted,
  inviteAcceptPendingFromSearchParams,
  invitePathWithAccept,
  markInviteAcceptStarted,
  REP_APP_HOME,
} from '@/lib/auth/inviteAuth';
import { userMustChangePassword, requiredPasswordChangeHref } from '@/lib/auth/mustChangePassword';
import { resolveRepInvitePostAuthHref } from '@/lib/resolveRepInvitePostAuthHref';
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

function normalizeEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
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

function InviteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[color:var(--bg)] px-4 py-10 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="mb-8 flex items-center justify-center">
        <SalesNestLogo variant="full" priority className="text-lg sm:text-xl" />
      </div>
      {children}
    </div>
  );
}

export default function InviteLandingPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = inviteTokenFromParams(params.token as string | string[] | undefined);
  const acceptPending = inviteAcceptPendingFromSearchParams(searchParams);

  const { user, profile, role, initialize, initialized, signOut, fetchProfile } = useAuthStore();

  const [validation, setValidation] = useState<ValidateTokenResponse | null>(null);
  const [validationLoading, setValidationLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [postAcceptHref, setPostAcceptHref] = useState<string | null>(null);
  const acceptAttemptedRef = useRef(false);

  const finishAccept = useCallback(
    async (_data: AcceptInvitationResponse) => {
      await useAuthStore.getState().fetchProfile({ force: true });
      const st = useAuthStore.getState();
      const href = resolveRepInvitePostAuthHref({
        profile: st.profile,
        role: st.role ?? validation?.role,
        user: st.user,
      });
      setPostAcceptHref(href);
      setAccepted(true);
      router.replace(href);
    },
    [router, validation?.role],
  );

  useEffect(() => {
    if (!initialized) {
      void initialize();
    }
  }, [initialized, initialize]);

  useEffect(() => {
    if (!initialized) return;

    if (!user) {
      setAuthReady(true);
      return;
    }

    let cancelled = false;
    setAuthReady(false);
    void fetchProfile({ force: true }).finally(() => {
      if (!cancelled) setAuthReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [initialized, user, fetchProfile]);

  useEffect(() => {
    if (!initialized || !user || !profile || !token) return;
    if (!acceptPending && !accepting && !accepted) return;
    if (userMustChangePassword(profile, user)) {
      router.replace(requiredPasswordChangeHref(invitePathWithAccept(token)));
    }
  }, [initialized, user, profile, token, router, acceptPending, accepting, accepted]);

  useEffect(() => {
    async function validate() {
      if (!token) {
        setValidation({ valid: false, error: 'not_found' });
        setValidationLoading(false);
        return;
      }
      const result = await validateToken(token);
      if (result.data) {
        setValidation(result.data);
      } else {
        setValidation({ valid: false, error: 'not_found' });
      }
      setValidationLoading(false);
    }
    void validate();
  }, [token]);

  useEffect(() => {
    acceptAttemptedRef.current = false;
    setAccepted(false);
    setPostAcceptHref(null);
    setAcceptError(null);
  }, [token]);

  const invitedEmail = normalizeEmail(validation?.email);
  const signedInEmail = normalizeEmail(user?.email ?? profile?.email);

  const inviteEmailMismatch =
    validation?.valid &&
    initialized &&
    authReady &&
    !!user &&
    Boolean(invitedEmail) &&
    Boolean(signedInEmail) &&
    invitedEmail !== signedInEmail;

  const inviteOrgMismatch =
    validation?.valid &&
    initialized &&
    authReady &&
    !!user &&
    !inviteEmailMismatch &&
    !!profile?.organization_id &&
    validation.organization_id &&
    String(validation.organization_id).toLowerCase() !==
      String(profile.organization_id).toLowerCase();

  const runAccept = useCallback(async () => {
    setAccepting(true);
    setAcceptError(null);

    const result = await acceptInvitation(token);
    if (result.error) {
      setAcceptError(result.error);
      setAccepting(false);
      return false;
    }

    if (result.data?.success) {
      clearInviteAcceptStarted();
      await finishAccept(result.data);
      setAccepting(false);
      return true;
    }

    setAcceptError(result.data?.message || 'Failed to accept invitation');
    setAccepting(false);
    return false;
  }, [token, finishAccept]);

  useEffect(() => {
    if (!acceptPending || validationLoading || !authReady || !validation?.valid || !initialized || !user) {
      return;
    }
    if (userMustChangePassword(profile, user)) return;
    if (inviteEmailMismatch || inviteOrgMismatch) return;
    if (acceptAttemptedRef.current || accepting || accepted) return;

    acceptAttemptedRef.current = true;
    void runAccept();
  }, [
    acceptPending,
    validationLoading,
    authReady,
    validation?.valid,
    initialized,
    user,
    profile,
    inviteEmailMismatch,
    inviteOrgMismatch,
    accepting,
    accepted,
    runAccept,
  ]);

  const handleAcceptInvitation = () => {
    markInviteAcceptStarted(token);
    if (!user) {
      router.push(
        buildInviteAcceptLoginUrl(token, {
          loginHint: validation?.email ?? undefined,
        }),
      );
      return;
    }
    if (userMustChangePassword(profile, user)) {
      router.push(requiredPasswordChangeHref(invitePathWithAccept(token)));
      return;
    }
    void runAccept();
  };

  const handleSwitchAccount = () => {
    const loginUrl = buildInviteSwitchLoginUrl(token, {
      loginHint: validation?.email ?? undefined,
    });
    void signOut(loginUrl, { global: true });
  };

  const pageLoading = validationLoading || !authReady || !initialized;

  if (pageLoading || !validation) {
    return (
      <InviteShell>
        <HatchInviteAcceptSkeleton />
      </InviteShell>
    );
  }

  if (!validation.valid) {
    const errorKey = validation.error || 'not_found';
    const alreadyAccepted = errorKey === 'already_accepted';

    if (alreadyAccepted && user && profile?.organization_id) {
      const href = resolveRepInvitePostAuthHref({
        profile,
        role: role ?? validation.role,
        user,
      });
      router.replace(href);
      return (
        <InviteShell>
          <HatchInviteAcceptSkeleton />
        </InviteShell>
      );
    }

    return (
      <InviteShell>
        <div className="w-full max-w-[400px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-8 text-center">
          <XCircle className="mx-auto size-12 text-[color:var(--r)]" aria-hidden />
          <h1 className="mt-4 text-[20px] font-semibold text-[color:var(--t1)]">
            {alreadyAccepted ? 'Invitation already accepted' : 'Invalid invitation'}
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">
            {ERROR_MESSAGES[errorKey] || 'This invitation link is invalid.'}
          </p>
          {alreadyAccepted ? (
            <p className="mt-3 text-[13px] text-[color:var(--t3)]">
              Sign in with the account that received this invite, or ask your admin to resend one.
            </p>
          ) : null}
          <Button variant="outline" className="mt-6" asChild>
            <Link href={REP_APP_HOME}>Go home</Link>
          </Button>
        </div>
      </InviteShell>
    );
  }

  if (accepted) {
    const continueHref = postAcceptHref ?? REP_APP_HOME;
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
            onClick={() => router.replace(continueHref)}
          >
            Continue
            <ArrowRight className="ml-1 size-4" aria-hidden />
          </Button>
        </div>
      </InviteShell>
    );
  }

  if (inviteEmailMismatch) {
    return (
      <InviteShell>
        <div className="w-full max-w-[440px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-6 sm:p-8">
          <p className="text-center text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">
            Team invitation
          </p>
          <h1 className="mt-2 text-center text-[24px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
            Wrong account
          </h1>
          <p className="mt-3 text-center text-[14px] leading-relaxed text-[color:var(--t2)]">
            This invite is for{' '}
            <span className="font-semibold text-[color:var(--t1)]">{validation.email}</span>, but
            you&apos;re signed in as{' '}
            <span className="font-semibold text-[color:var(--t1)]">{user?.email || profile?.email}</span>.
          </p>
          <div className="mt-6 space-y-2.5">
            <Button
              variant="gradient"
              className="h-11 w-full text-[14px] font-semibold"
              onClick={handleSwitchAccount}
            >
              <LogOut className="mr-2 size-4 opacity-90" aria-hidden />
              Sign in with {validation.email}
              <ArrowRight className="ml-1 size-4" aria-hidden />
            </Button>
            <Button variant="outline" className="h-11 w-full" onClick={() => router.replace(REP_APP_HOME)}>
              Go to home
            </Button>
          </div>
        </div>
      </InviteShell>
    );
  }

  if (inviteOrgMismatch) {
    return (
      <InviteShell>
        <InviteWrongWorkspaceCard
          inviteToken={token}
          targetOrgName={validation.organization_name || 'this team'}
          inviteEmail={validation.email}
          userEmail={user?.email}
          onJoinWorkspace={() => void runAccept()}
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
        {validation.email ? (
          <p className="mt-3 flex items-center justify-center gap-2 text-center text-[13px] text-[color:var(--t2)]">
            <Mail className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
            <span>
              Invited as{' '}
              <span className="font-medium text-[color:var(--t1)]">{validation.email}</span>
            </span>
          </p>
        ) : null}

        <div className="mt-6 space-y-3">
          {acceptError ? (
            <Alert variant="destructive">
              <AlertDescription>{acceptError}</AlertDescription>
            </Alert>
          ) : null}

          <Button
            variant="gradient"
            className="h-11 w-full text-[14px] font-semibold"
            disabled={accepting}
            onClick={handleAcceptInvitation}
          >
            {accepting ? 'Accepting invitation…' : 'Accept invitation'}
            {!accepting ? <ArrowRight className="ml-1 size-4" aria-hidden /> : null}
          </Button>

          <p className="text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
            You&apos;ll sign in next, set your password, connect your workspace tools, then land on your
            dashboard.
          </p>
        </div>
      </div>
    </InviteShell>
  );
}
