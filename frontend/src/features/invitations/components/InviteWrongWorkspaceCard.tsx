'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, LogOut, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { buildInviteSwitchLoginUrl } from '@/lib/auth/inviteAuth';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

export type InviteWrongWorkspaceCardProps = {
  inviteToken: string;
  targetOrgName: string;
  inviteEmail?: string | null;
  userEmail?: string | null;
  onJoinWorkspace: () => void | Promise<void>;
  joining?: boolean;
  className?: string;
};

function normalizeEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function InviteWrongWorkspaceCard({
  inviteToken,
  targetOrgName,
  inviteEmail,
  userEmail,
  onJoinWorkspace,
  joining = false,
  className,
}: InviteWrongWorkspaceCardProps) {
  const { signOut } = useAuthStore();
  const [signingOut, setSigningOut] = useState(false);

  const invitedEmail = normalizeEmail(inviteEmail);
  const signedInEmail = normalizeEmail(userEmail);
  const canSwitchInPlace =
    Boolean(invitedEmail) && Boolean(signedInEmail) && invitedEmail === signedInEmail;

  const handleSignInWithInviteAccount = async () => {
    setSigningOut(true);
    const loginUrl = buildInviteSwitchLoginUrl(inviteToken, {
      loginHint: inviteEmail ?? undefined,
      message: inviteEmail
        ? `Choose the Google account for ${inviteEmail} to join ${targetOrgName}.`
        : `Choose the Google account that should join ${targetOrgName}.`,
    });
    await signOut(loginUrl, { global: true });
  };

  return (
    <div
      className={cn(
        'w-full max-w-[440px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-6 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.55)] sm:p-8',
        className,
      )}
    >
      <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-[color:var(--at)] text-[color:var(--a)]">
        <Building2 className="size-6" aria-hidden />
      </div>

      <h1 className="mt-5 text-center text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
        Different workspace
      </h1>

      <p className="mt-3 text-center text-[14px] leading-relaxed text-[color:var(--t2)]">
        This invite is for{' '}
        <span className="font-semibold text-[color:var(--t1)]">{targetOrgName}</span>, but you&apos;re signed in to
        another workspace.
      </p>

      {invitedEmail ? (
        <p className="mt-3 flex items-center justify-center gap-2 text-center text-[13px] text-[color:var(--t2)]">
          <Mail className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <span>
            Invited as{' '}
            <span className="font-medium text-[color:var(--t1)]">{invitedEmail}</span>
          </span>
        </p>
      ) : null}

      <div className="mt-6 flex flex-col gap-2.5">
        {canSwitchInPlace ? (
          <Button
            type="button"
            variant="gradient"
            className="h-11 w-full text-[14px] font-semibold"
            disabled={joining}
            onClick={() => void onJoinWorkspace()}
          >
            {joining ? 'Joining workspace…' : `Join ${targetOrgName}`}
            {!joining ? <ArrowRight className="ml-1 size-4" aria-hidden /> : null}
          </Button>
        ) : (
          <Button
            type="button"
            variant="gradient"
            className="h-11 w-full text-[14px] font-semibold"
            disabled={signingOut}
            onClick={() => void handleSignInWithInviteAccount()}
          >
            {signingOut ? (
              'Signing out…'
            ) : (
              <>
                <LogOut className="mr-2 size-4 opacity-90" aria-hidden />
                Sign in with invite account
              </>
            )}
          </Button>
        )}

        {!canSwitchInPlace ? (
          <p className="px-1 text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
            We&apos;ll sign you out completely, then open Google so you can pick the account for this invite.
          </p>
        ) : (
          <>
            <p className="px-1 text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
              Your sign-in email matches this invite — you can join without signing out.
            </p>
            <button
              type="button"
              className="text-center text-[12px] font-medium text-[color:var(--blue)] underline-offset-2 hover:underline disabled:opacity-50"
              disabled={signingOut}
              onClick={() => void handleSignInWithInviteAccount()}
            >
              Use a different Google account instead
            </button>
          </>
        )}

        <Button
          type="button"
          variant="outline"
          className="h-10 w-full border-[color:var(--line2)] bg-transparent text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          asChild
        >
          <Link href="/home">Stay in my current workspace</Link>
        </Button>
      </div>
    </div>
  );
}
