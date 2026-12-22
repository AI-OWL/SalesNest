'use client';

import Link from 'next/link';
import { ChevronRight, Shield } from 'lucide-react';
import { SETTINGS_PANEL } from '@/components/settings/settingsFormTokens';
import { InviteEmailForm } from '@/features/invitations/components/InviteEmailForm';
import { TeamInviteActivityPanel } from '@/features/invitations/components/workspace/TeamInviteActivityPanel';
import type { InvitePersonInput, SendInvitationsResponse } from '@/features/invitations/api';
import { TEAM_INVITE_SURFACE } from '@/features/invitations/lib/inviteWorkspaceConstants';
import type { TeamInviteActivityState } from '@/features/invitations/types/teamInviteWorkspace';
import { cn } from '@/lib/utils';

type TeamInvitePaywallNoticeProps = {
  message?: string | null;
};

export function TeamInvitePaywallNotice({ message }: TeamInvitePaywallNoticeProps) {
  return (
    <div className="rounded-xl border border-[color:color-mix(in_oklab,var(--a)_25%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_6%,var(--s2))] px-4 py-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2.5">
          <Shield className="mt-0.5 size-4 shrink-0 text-[color:var(--a)]" />
          <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
            {message || 'This workspace is out of seats. Upgrade to invite more people.'}
          </p>
        </div>
        <Link
          href="/billing?adjust=seats"
          className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--blue)] px-4 py-2 text-sn-sm font-semibold text-white hover:brightness-110"
        >
          Upgrade seats
        </Link>
      </div>
    </div>
  );
}

type TeamInviteSendSectionProps = {
  presetInviteEmail?: string | null;
  disabled?: boolean;
  onSend: (invitees: InvitePersonInput[], role: string) => Promise<SendInvitationsResponse | null>;
  sending: boolean;
  variant: 'page' | 'embedded';
};

export function TeamInviteSendSection({
  presetInviteEmail,
  disabled,
  onSend,
  sending,
  variant,
}: TeamInviteSendSectionProps) {
  const isPage = variant === 'page';

  const form = (
    <InviteEmailForm
      onSend={onSend}
      sending={sending}
      disabled={disabled}
      initialEmail={presetInviteEmail}
      embedded={!isPage}
      plain={isPage}
      fillHeight={isPage}
    />
  );

  if (!isPage) {
    return (
      <div id="team-invite-form" className="px-5 py-5">
        {form}
      </div>
    );
  }

  return (
    <section
      id="team-invite-form"
      className={cn(TEAM_INVITE_SURFACE, 'flex h-full min-h-0 flex-1 flex-col px-5 py-5 sm:px-6 sm:py-6')}
    >
      <header className="mb-5 shrink-0">
        <h2 className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">
          Send invite
        </h2>
        <p className="mt-1 min-h-[2.5rem] text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Add emails, pick a role, and we&apos;ll send login credentials.
        </p>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{form}</div>
    </section>
  );
}

type TeamInviteTeamSectionProps = {
  activity: TeamInviteActivityState;
  variant: 'page' | 'embedded';
  teamLinkHref?: string;
  teamLinkLabel?: string;
};

export function TeamInviteTeamSection({
  activity,
  variant,
  teamLinkHref = '/team',
  teamLinkLabel = 'Full team view',
}: TeamInviteTeamSectionProps) {
  const isPage = variant === 'page';

  const panel = <TeamInviteActivityPanel {...activity} variant={variant} />;

  if (!isPage) {
    return (
      <div className={cn(SETTINGS_PANEL, 'overflow-hidden')}>
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] px-5 py-4">
          <div className="min-w-0">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Your team</p>
            <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">
              Active members and invites waiting to be accepted.
            </p>
          </div>
          <Link
            href={teamLinkHref}
            className="inline-flex shrink-0 items-center gap-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
          >
            Full team
            <ChevronRight className="size-3.5" />
          </Link>
        </div>
        {panel}
      </div>
    );
  }

  return (
    <section aria-label="Team roster and invitations">
      <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">
            Roster & invitations
          </h2>
          <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
            Track who joined and manage outstanding invites.
          </p>
        </div>
        <Link href={teamLinkHref} className="text-sn-sm font-medium text-[color:var(--blue)] hover:underline">
          {teamLinkLabel}
        </Link>
      </header>
      <div className={cn(TEAM_INVITE_SURFACE, 'overflow-hidden')}>{panel}</div>
    </section>
  );
}
