'use client';

import Link from 'next/link';
import { ChevronRight, Mail, UserCheck, Users } from 'lucide-react';
import type { PaywallCheckResponse } from '@/features/invitations/api';
import { TEAM_INVITE_SURFACE } from '@/features/invitations/lib/inviteWorkspaceConstants';
import { cn } from '@/lib/utils';

const STEPS = [
  {
    icon: Mail,
    title: 'Send invites',
    description: 'Add work emails and pick a role for each batch.',
  },
  {
    icon: UserCheck,
    title: 'They accept',
    description: 'Teammates get login credentials and join your workspace.',
  },
  {
    icon: Users,
    title: 'Track on roster',
    description: 'Accepted members show up below . Resend or revoke anytime.',
  },
] as const;

type TeamInviteHowItWorksProps = {
  loading?: boolean;
  paywallStatus?: PaywallCheckResponse | null;
};

export function TeamInviteHowItWorks({ loading, paywallStatus }: TeamInviteHowItWorksProps) {
  if (loading) {
    return (
      <section
        aria-label="How invites work"
        className={cn(TEAM_INVITE_SURFACE, 'h-full min-h-[320px] animate-pulse px-5 py-5 sm:px-6 sm:py-6')}
      />
    );
  }

  const seatLimit = paywallStatus?.team_member_limit;
  const seatCount = paywallStatus?.team_member_count;
  const showSeats =
    typeof seatLimit === 'number' && seatLimit > 0 && typeof seatCount === 'number';

  return (
    <section
      aria-label="How invites work"
      className={cn(TEAM_INVITE_SURFACE, 'flex h-full min-h-0 flex-1 flex-col px-5 py-5 sm:px-6 sm:py-6')}
    >
      <header className="mb-5 shrink-0">
        <h2 className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">
          How it works
        </h2>
        <p className="mt-1 min-h-[2.5rem] text-[13px] leading-relaxed text-[color:var(--t2)]">
          Three steps from invite to active teammate on your roster.
        </p>
      </header>

      <ol className="min-h-0 flex-1 space-y-3">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <li
              key={step.title}
              className="flex gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s4)_40%,var(--s3))] px-3.5 py-3"
            >
              <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[11px] font-bold tabular-nums text-[color:var(--blue)]">
                {index + 1}
              </div>
              <div className="min-w-0 pt-0.5">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--t1)]">
                  <Icon className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
                  {step.title}
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
                  {step.description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-auto flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[color:var(--line2)] pt-5">
        {showSeats ? (
          <p className="text-[12px] text-[color:var(--t2)]">
            <span className="font-semibold tabular-nums text-[color:var(--t1)]">
              {seatCount} / {seatLimit}
            </span>{' '}
            team seats used
          </p>
        ) : (
          <p className="text-[12px] text-[color:var(--t2)]">Resend or revoke invites from the roster below.</p>
        )}
        <Link
          href="/team"
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
        >
          Manage team
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
