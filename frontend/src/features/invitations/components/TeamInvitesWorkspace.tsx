'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { SETTINGS_PANEL } from '@/components/settings/settingsFormTokens';
import { ENTERPRISE_PAGE_TYPOGRAPHY } from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';
import { TeamInviteAlerts } from '@/features/invitations/components/workspace/TeamInviteAlerts';
import { TeamInviteInlineSummary } from '@/features/invitations/components/workspace/TeamInviteInlineSummary';
import {
  TeamInvitePaywallNotice,
  TeamInviteSendSection,
  TeamInviteTeamSection,
} from '@/features/invitations/components/workspace/TeamInviteSections';
import { TeamInviteHowItWorks } from '@/features/invitations/components/workspace/TeamInviteHowItWorks';
import { useTeamInviteWorkspace } from '@/features/invitations/hooks/useTeamInviteWorkspace';
import type { TeamInviteWorkspaceProps } from '@/features/invitations/types/teamInviteWorkspace';
import { cn } from '@/lib/utils';

function EmbeddedSettingsPanel({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn(SETTINGS_PANEL, 'overflow-hidden')}>
      <div className="border-b border-[color:var(--line2)] px-5 py-4">
        <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{title}</p>
        <p className="mt-0.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">{description}</p>
      </div>
      {children}
    </div>
  );
}

export function TeamInvitesWorkspace({
  presetInviteEmail = null,
  showHeader = true,
  embedded = false,
}: TeamInviteWorkspaceProps) {
  const workspace = useTeamInviteWorkspace(presetInviteEmail);

  const activityState = {
    tab: workspace.activityTab,
    onTabChange: workspace.setActivityTab,
    loading: workspace.pageLoading,
    embedded,
    rosterMembers: workspace.rosterMembers,
    pendingInvites: workspace.pendingInvites,
    recentInvites: workspace.recentInvites,
    resendingId: workspace.resendingId,
    sending: workspace.sending,
    revokingId: workspace.revokingId,
    onResend: workspace.handleResend,
    onRevoke: workspace.handleRevoke,
  };

  const paywallNotice = workspace.paywallStatus?.requires_payment ? (
    <TeamInvitePaywallNotice message={workspace.paywallStatus.message} />
  ) : null;

  if (embedded) {
    return (
      <div className="flex flex-col gap-4">
        <TeamInviteAlerts
          successMessage={workspace.successMessage}
          error={workspace.error}
          onDismissSuccess={workspace.clearSuccess}
        />

        <TeamInviteInlineSummary
          rosterCount={workspace.rosterMembers.length}
          pendingCount={workspace.pendingInvites.length}
          repCount={workspace.repCount}
          loading={workspace.pageLoading}
        />

        <EmbeddedSettingsPanel
          title="Invite teammates"
          description="Send email invites with login credentials. New members appear on your roster after they accept."
        >
          <TeamInviteSendSection
            presetInviteEmail={presetInviteEmail}
            disabled={workspace.paywallStatus?.requires_payment}
            onSend={(invitees, role) =>
              workspace.sendInvitations(
                invitees.map((person) => person.email),
                role,
                undefined,
                invitees,
              )
            }
            sending={workspace.sending}
            variant="embedded"
          />
        </EmbeddedSettingsPanel>

        <TeamInviteTeamSection activity={activityState} variant="embedded" />

        {paywallNotice}

        <p className="text-sn-xs leading-relaxed text-[color:var(--t3)]">
          Need invite history or advanced member management?{' '}
          <Link href="/team/invite" className="font-medium text-[color:var(--blue)] hover:underline">
            Open team workspace
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'mx-auto w-full space-y-6 px-7 pb-10 pt-2',
        WORKSPACE_CONTENT_MAX,
        ENTERPRISE_PAGE_TYPOGRAPHY,
      )}
    >
      {showHeader ? (
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--line)] pb-5">
          <div>
            <p className="text-sn-xs font-bold uppercase tracking-widest text-[color:var(--t3)]">
              Organization
            </p>
            <h2 className="mt-1 text-[1.4rem] font-bold tracking-tight text-[color:var(--t1)]">
              Invite teammates
            </h2>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              Send email invites with login credentials. New members appear on your roster after they
              accept.
            </p>
          </div>
          <Link
            href="/team"
            className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-sn-sm font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]"
          >
            View team
            <ChevronRight className="size-3.5" />
          </Link>
        </div>
      ) : null}

      <TeamInviteAlerts
        successMessage={workspace.successMessage}
        error={workspace.error}
        onDismissSuccess={workspace.clearSuccess}
      />

      <TeamInviteInlineSummary
        rosterCount={workspace.rosterMembers.length}
        pendingCount={workspace.pendingInvites.length}
        repCount={workspace.repCount}
        loading={workspace.pageLoading}
      />

      <div className="grid items-stretch gap-6 lg:grid-cols-2 lg:grid-rows-1">
        <TeamInviteSendSection
          presetInviteEmail={presetInviteEmail}
          disabled={workspace.paywallStatus?.requires_payment}
          onSend={(invitees, role) =>
            workspace.sendInvitations(
              invitees.map((person) => person.email),
              role,
              undefined,
              invitees,
            )
          }
          sending={workspace.sending}
          variant="page"
        />

        <TeamInviteHowItWorks
          loading={workspace.pageLoading}
          paywallStatus={workspace.paywallStatus}
        />
      </div>

      <TeamInviteTeamSection activity={activityState} variant="page" />

      {paywallNotice}
    </div>
  );
}
