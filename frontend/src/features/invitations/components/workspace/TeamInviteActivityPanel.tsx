'use client';

import { Clock, Loader2, Send, X } from 'lucide-react';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { invitationDisplayStatus } from '@/features/invitations/api';
import { TeamInviteActivityList } from '@/features/invitations/components/workspace/TeamInviteActivityList';
import { memberInitials, inviteStatusClass } from '@/features/invitations/lib/inviteDisplayUtils';
import {
  EMBEDDED_LIST_MAX_HEIGHT_PX,
  EMBEDDED_TEAM_INVITE_TABS,
  PENDING_PAGE_SIZE,
  RECENT_PAGE_SIZE,
  ROSTER_PAGE_SIZE,
  TEAM_INVITE_ACTIVITY_TABS,
  TEAM_INVITE_PAGE_LIST_HEIGHT_PX,
} from '@/features/invitations/lib/inviteWorkspaceConstants';
import { usePagedList } from '@/features/invitations/lib/usePagedList';
import type { TeamInviteActivityState } from '@/features/invitations/types/teamInviteWorkspace';
import { formatRoleLabel } from '@/features/team/teamMemberUtils';
import { cn } from '@/lib/utils';
import { firstNameFromLabel } from '@/lib/utils/display';

const INVITE_LIST_ROW_CLASS = 'flex h-[56px] items-center gap-3 px-5';

const roleLabel = formatRoleLabel;

function MemberAvatar({ name }: { name: string }) {
  return (
    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[11px] font-semibold text-[color:var(--blue)]">
      {memberInitials(name)}
    </div>
  );
}

type TeamInviteActivityPanelProps = TeamInviteActivityState & {
  variant: 'page' | 'embedded';
};

export function TeamInviteActivityPanel({
  tab,
  onTabChange,
  loading,
  embedded,
  rosterMembers,
  pendingInvites,
  recentInvites,
  resendingId,
  sending,
  revokingId,
  onResend,
  onRevoke,
  variant,
}: TeamInviteActivityPanelProps) {
  const rosterPage = usePagedList(rosterMembers, ROSTER_PAGE_SIZE);
  const pendingPage = usePagedList(pendingInvites, PENDING_PAGE_SIZE);
  const recentPage = usePagedList(recentInvites, RECENT_PAGE_SIZE);

  const activityTabs = embedded ? EMBEDDED_TEAM_INVITE_TABS : TEAM_INVITE_ACTIVITY_TABS;
  const listMaxHeight = variant === 'embedded' ? EMBEDDED_LIST_MAX_HEIGHT_PX : null;
  const listFixedHeight = variant === 'page' ? TEAM_INVITE_PAGE_LIST_HEIGHT_PX : null;
  const listHeightProps = {
    listMaxHeight,
    listFixedHeight,
  };

  if (loading) {
    return (
      <div
        className="flex flex-col px-2 py-6"
        aria-busy="true"
        aria-live="polite"
      >
        <RouteMorphLoading label="Loading team" variant="embedded" />
      </div>
    );
  }

  const rosterList = (
    <TeamInviteActivityList
      items={rosterMembers}
      pageSize={ROSTER_PAGE_SIZE}
      page={rosterPage.page}
      totalPages={rosterPage.totalPages}
      onPageChange={rosterPage.setPage}
      showPaginationWhenEmpty
      {...listHeightProps}
      empty={
        <div className="text-center">
          <p className="text-[13px] font-medium text-[color:var(--t1)]">No one on the roster yet</p>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">
            Teammates appear here after they accept their invite.
          </p>
        </div>
      }
    >
      <ul className="divide-y divide-[color:var(--line2)]">
        {rosterPage.slice.map((member) => (
          <li key={member.id} className={INVITE_LIST_ROW_CLASS}>
            <MemberAvatar name={member.full_name || member.email} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
                {firstNameFromLabel(member.full_name) || member.full_name || member.email}
              </p>
              <p className="truncate text-[12px] text-[color:var(--t2)]">{member.email}</p>
            </div>
            <span className="hidden shrink-0 text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)] sm:inline">
              {roleLabel(member.role)}
            </span>
            <span className="shrink-0 text-[11px] font-medium text-[color:var(--g)]">Active</span>
          </li>
        ))}
      </ul>
    </TeamInviteActivityList>
  );

  const pendingList = (
    <TeamInviteActivityList
      items={pendingInvites}
      pageSize={PENDING_PAGE_SIZE}
      page={pendingPage.page}
      totalPages={pendingPage.totalPages}
      onPageChange={pendingPage.setPage}
      emptyPlacement="top"
      showPaginationWhenEmpty
      {...listHeightProps}
      empty={
        <p className="max-w-sm text-center text-[13px] leading-relaxed text-[color:var(--t2)]">
          No pending invites. Everyone invited has joined, or you haven&apos;t sent any yet.
        </p>
      }
    >
      <ul className="divide-y divide-[color:var(--line2)]">
        {pendingPage.slice.map((invite) => (
          <li key={invite.id} className={INVITE_LIST_ROW_CLASS}>
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)]">
              <Clock className="size-3.5 text-[color:var(--t3)]" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{invite.email}</p>
              <p className="truncate text-[12px] text-[color:var(--t2)]">
                {roleLabel(invite.role || 'salesrep')} · Awaiting accept
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void onResend(invite.id)}
                disabled={!!resendingId || sending}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-[color:var(--blue)] hover:underline disabled:opacity-50"
              >
                {resendingId === invite.id ? (
                  <Loader2 className="size-3 animate-spin" aria-hidden />
                ) : (
                  <Send className="size-3" aria-hidden />
                )}
                Resend
              </button>
              <button
                type="button"
                onClick={() => void onRevoke(invite.id)}
                disabled={!!revokingId}
                className="rounded-md p-1.5 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--r)] disabled:opacity-50"
                title="Revoke invite"
                aria-label={`Revoke invite for ${invite.email}`}
              >
                {revokingId === invite.id ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <X className="size-3.5" aria-hidden />
                )}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </TeamInviteActivityList>
  );

  const recentList = (
    <TeamInviteActivityList
      items={recentInvites}
      pageSize={RECENT_PAGE_SIZE}
      page={recentPage.page}
      totalPages={recentPage.totalPages}
      onPageChange={recentPage.setPage}
      showPaginationWhenEmpty
      {...listHeightProps}
      empty={<p className="text-center text-[13px] text-[color:var(--t2)]">No invite history yet.</p>}
    >
      <ul className="divide-y divide-[color:var(--line2)]">
        {recentPage.slice.map((invite) => (
          <li key={invite.id} className={INVITE_LIST_ROW_CLASS}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{invite.email}</p>
              <p className="truncate text-[12px] text-[color:var(--t2)]">
                {new Date(invite.created_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}{' '}
                · {roleLabel(invite.role || 'salesrep')}
              </p>
            </div>
            <span
              className={cn(
                'shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold capitalize',
                inviteStatusClass(invitationDisplayStatus(invite)),
              )}
            >
              {invitationDisplayStatus(invite)}
            </span>
          </li>
        ))}
      </ul>
    </TeamInviteActivityList>
  );

  return (
    <>
      <div
        className="flex gap-0 border-b border-[color:var(--line2)] px-5"
        role="tablist"
        aria-label="Team views"
      >
        {activityTabs.map((activityTab) => {
          const Icon = activityTab.icon;
          const selected = tab === activityTab.id;
          const count =
            activityTab.id === 'roster'
              ? rosterMembers.length
              : activityTab.id === 'pending'
                ? pendingInvites.length
                : recentInvites.length;

          return (
            <button
              key={activityTab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onTabChange(activityTab.id)}
              className={cn(
                'mr-6 inline-flex items-center gap-2 border-b-2 px-0.5 py-3 text-[13px] font-medium transition-colors last:mr-0',
                selected
                  ? 'border-[color:var(--blue)] text-[color:var(--t1)]'
                  : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              <Icon className="size-3.5 shrink-0 opacity-70" aria-hidden />
              {activityTab.label}
              {count > 0 ? (
                <span className="tabular-nums text-[12px] text-[color:var(--t3)]">{count}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {tab === 'roster' ? rosterList : null}
      {tab === 'pending' ? pendingList : null}
      {tab === 'recent' && !embedded ? recentList : null}
    </>
  );
}
