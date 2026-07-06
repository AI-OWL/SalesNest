'use client';

import Link from 'next/link';
import { ArrowRight, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { inviteLandingHref } from '@/lib/auth/inviteAuth';

export type InviteAcceptBeforeLoginScreenProps = {
  inviteToken: string;
  organizationName?: string | null;
  inviteEmail?: string | null;
};

export function InviteAcceptBeforeLoginScreen({
  inviteToken,
  organizationName,
  inviteEmail,
}: InviteAcceptBeforeLoginScreenProps) {
  const inviteHref = inviteLandingHref(inviteToken);
  const orgLabel = organizationName?.trim() || 'your team';

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[color:var(--bg)] px-4 py-10 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <div className="mb-8 flex items-center justify-center">
        <SalesNestLogo variant="full" priority className="text-lg sm:text-xl" />
      </div>

      <div className="w-full max-w-[440px] rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-6 sm:p-8">
        <p className="text-center text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">
          Invitation required
        </p>
        <h1 className="mt-2 text-center text-[24px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
          Accept your invitation first
        </h1>
        <p className="mt-3 text-center text-[14px] leading-relaxed text-[color:var(--t2)]">
          Before you can sign in, open your invitation and click{' '}
          <span className="font-semibold text-[color:var(--t1)]">Accept invitation</span>. That starts
          your setup for <span className="font-semibold text-[color:var(--t1)]">{orgLabel}</span>.
        </p>

        {inviteEmail ? (
          <p className="mt-3 flex items-center justify-center gap-2 text-center text-[13px] text-[color:var(--t2)]">
            <Mail className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
            <span>
              Use the account for{' '}
              <span className="font-medium text-[color:var(--t1)]">{inviteEmail}</span>
            </span>
          </p>
        ) : null}

        <div className="mt-6 space-y-2.5">
          <Button variant="gradient" className="h-11 w-full text-[14px] font-semibold" asChild>
            <Link href={inviteHref}>
              Go to my invitation
              <ArrowRight className="ml-1 size-4" aria-hidden />
            </Link>
          </Button>
          <p className="px-1 text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
            Check your inbox for the invite email from SalesNest if you don&apos;t have the link handy.
          </p>
          <Button variant="outline" className="h-11 w-full" asChild>
            <Link href="/">Back to home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
