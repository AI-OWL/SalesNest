'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  History,
  Send,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { useInvitationsStore } from '@/store/invitationsStore';
import { InviteEmailForm } from '@/features/invitations/components/InviteEmailForm';
import { invitationDisplayStatus, isInvitationPending } from '@/features/invitations/api';
import { getTeamMembers, type TeamMember } from '@/features/settings/api';
import { isRepRole } from '@/features/team/teamMemberUtils';
import { cn } from '@/lib/utils';

const ROSTER_PAGE_SIZE = 8;
const PENDING_PAGE_SIZE = 8;
const RECENT_PAGE_SIZE = 8;
/** Fixed scroll region for roster / pending / history lists. */
const ACTIVITY_LIST_HEIGHT_PX = 360;

const TEAM_PANEL = 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]';

type ActivityTab = 'roster' | 'pending' | 'recent';

interface TeamInvitesWorkspaceProps {
  presetInviteEmail?: string | null;
  showHeader?: boolean;
  /** Tighter layout for settings modal / settings page (no standalone page padding). */
  embedded?: boolean;
}

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    salesrep: 'Rep',
    rep: 'Rep',
    manager: 'Manager',
    admin: 'Admin',
    owner: 'Owner',
  };
  return map[role] ?? role;
}

function memberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function inviteStatusClass(status: string): string {
  if (status === 'accepted') {
    return 'border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]';
  }
  if (status === 'pending') {
    return 'border-amber-500/25 bg-amber-500/10 text-amber-300';
  }
  return 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]';
}

function usePagedList<T>(items: T[], pageSize: number) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize) || 1);

  const slice = useMemo(() => {
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [items.length, pageSize]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  return { page, setPage, totalPages, slice };
}

type ActivityListProps = {
  items: unknown[];
  pageSize: number;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  loading?: boolean;
  empty: ReactNode;
  emptyPlacement?: 'center' | 'top';
  showPaginationWhenEmpty?: boolean;
  children: ReactNode;
};

function ActivityList({
  items,
  pageSize,
  page,
  totalPages,
  onPageChange,
  loading,
  empty,
  emptyPlacement = 'center',
  showPaginationWhenEmpty = false,
  children,
}: ActivityListProps) {
  return (
    <div className="flex min-h-0 flex-col">
      <div
        className="sn-scrollbar-none overflow-y-auto"
        style={{ height: ACTIVITY_LIST_HEIGHT_PX }}
      >
        {loading ? (
          <div className="space-y-0 divide-y divide-white/[0.03]">
            {Array.from({ length: Math.min(pageSize, 6) }).map((_, i) => (
              <div key={i} className="h-[52px] animate-pulse bg-[color:var(--s3)]/30 px-5" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div
            className={cn(
              'flex h-full justify-center px-5 py-8',
              emptyPlacement === 'top' ? 'items-start pt-12' : 'items-center',
            )}
          >
            {empty}
          </div>
        ) : (
          children
        )}
      </div>

      {!loading && (items.length > 0 || showPaginationWhenEmpty) ? (
        <DataTablePagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={items.length}
          itemsPerPage={pageSize}
          onPageChange={onPageChange}
          showWhenEmpty={showPaginationWhenEmpty}
        />
      ) : null}
    </div>
  );
}

const ACTIVITY_TABS: {
  id: ActivityTab;
  label: string;
  icon: typeof Users;
}[] = [
  { id: 'roster', label: 'Roster', icon: Users },
  { id: 'pending', label: 'Pending', icon: Clock },
  { id: 'recent', label: 'History', icon: History },
];

export function TeamInvitesWorkspace({
  presetInviteEmail = null,
  showHeader = true,
  embedded = false,
}: TeamInvitesWorkspaceProps) {
  const {
    invitations,
    paywallStatus,
    sending,
    loading: invitesLoading,
    error,
    successMessage,
    fetchInvitations,
    sendInvitations,
    revokeInvitation,
    checkPaywall,
    clearSuccess,
  } = useInvitationsStore();

  const [members, setMembers] = useState<TeamMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [activityTab, setActivityTab] = useState<ActivityTab>('roster');
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    setMembersLoading(true);
    const { data } = await getTeamMembers();
    setMembers(data?.members ?? []);
    setMembersLoading(false);
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadMembers(), fetchInvitations(true), checkPaywall()]);
  }, [loadMembers, fetchInvitations, checkPaywall]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!presetInviteEmail?.trim()) return;
    window.setTimeout(() => {
      document.getElementById('team-invite-email-input')?.focus();
    }, 100);
  }, [presetInviteEmail]);

  useEffect(() => {
    if (!successMessage) return;
    void loadMembers();
    const t = window.setTimeout(() => clearSuccess(), 9000);
    return () => window.clearTimeout(t);
  }, [successMessage, clearSuccess, loadMembers]);

  const pendingInvites = useMemo(
    () => invitations.filter((i) => isInvitationPending(i)),
    [invitations],
  );
  const recentInvites = useMemo(
    () =>
      [...invitations]
        .filter((i) => i.invite_type === 'email')
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [invitations],
  );
  const rosterMembers = useMemo(
    () => members.filter((m) => !m.is_current_user),
    [members],
  );
  const repCount = useMemo(() => members.filter((m) => isRepRole(m.role)).length, [members]);
  const leaderCount = useMemo(
    () => members.filter((m) => !isRepRole(m.role) && !m.is_current_user).length,
    [members],
  );

  const rosterPage = usePagedList(rosterMembers, ROSTER_PAGE_SIZE);
  const pendingPage = usePagedList(pendingInvites, PENDING_PAGE_SIZE);
  const recentPage = usePagedList(recentInvites, RECENT_PAGE_SIZE);

  const pageLoading = membersLoading || invitesLoading;

  const handleResend = async (inviteId: string) => {
    const invite = invitations.find((item) => item.id === inviteId);
    if (!invite) return;
    setResendingId(inviteId);
    try {
      await sendInvitations([invite.email], invite.role || 'salesrep');
      await refreshAll();
    } finally {
      setResendingId(null);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    setRevokingId(inviteId);
    try {
      await revokeInvitation(inviteId);
      await refreshAll();
    } finally {
      setRevokingId(null);
    }
  };

  const focusInviteForm = () => {
    document.getElementById('team-invite-email-input')?.focus();
    document.getElementById('team-invite-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      className={cn(
        'space-y-5',
        embedded
          ? 'w-full'
          : 'mx-auto w-full max-w-[1400px] px-7 pb-10 pt-4 [font-family:var(--font-inter),system-ui,sans-serif]',
      )}
    >
      {showHeader ? (
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[color:var(--line)] pb-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]">
              Organization
            </p>
            <h2 className="mt-1 text-[1.4rem] font-bold tracking-tight text-[color:var(--t1)]">
              Invite teammates
            </h2>
            <p className="mt-1 text-[12px] text-[color:var(--t2)]">
              Send email invites with login credentials. New members appear on your roster after they
              accept.
            </p>
          </div>
          <Link
            href="/team"
            className="inline-flex items-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] active:scale-[0.98]"
          >
            View team
          </Link>
        </div>
      ) : null}

      {successMessage ? (
        <div
          className="flex items-start gap-3 rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)] px-4 py-3 text-[12px] text-[color:var(--t2)]"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" />
          <p className="flex-1 leading-snug text-[color:var(--t1)]">{successMessage}</p>
          <button
            type="button"
            onClick={() => clearSuccess()}
            className="shrink-0 rounded-md p-1 text-[color:var(--t3)] hover:text-[color:var(--t1)]"
            aria-label="Dismiss"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-[12px] text-red-300">
          {error}
        </div>
      ) : null}

      {!embedded ? (
        <section aria-label="Invite overview metrics" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <WorkspaceKpiStatisticCard
            title="On roster"
            valueDisplay={pageLoading ? '—' : String(rosterMembers.length)}
            deltaDisplay="—"
            tone="neutral"
            comparisonLead="joined your org"
            priorDisplay="Excludes you"
            headerIcon={Users}
            headerIconShellClassName="bg-sky-500/10 text-sky-400 ring-sky-500/25"
          />
          <WorkspaceKpiStatisticCard
            title="Sales reps"
            valueDisplay={pageLoading ? '—' : String(repCount)}
            deltaDisplay="—"
            tone="neutral"
            comparisonLead="practice seats"
            priorDisplay="Rep role"
            headerIcon={UserPlus}
            headerIconShellClassName="bg-violet-500/10 text-violet-300 ring-violet-500/25"
          />
          <WorkspaceKpiStatisticCard
            title="Pending invites"
            valueDisplay={pageLoading ? '—' : String(pendingInvites.length)}
            deltaDisplay="—"
            tone="neutral"
            comparisonLead="awaiting accept"
            priorDisplay="Email invites"
            headerIcon={Clock}
            headerIconShellClassName="bg-orange-500/10 text-orange-300 ring-orange-400/30"
          />
          <WorkspaceKpiStatisticCard
            title="Managers & admins"
            valueDisplay={pageLoading ? '—' : String(leaderCount)}
            deltaDisplay="—"
            tone="neutral"
            comparisonLead="leadership seats"
            priorDisplay="Can manage team"
            headerIcon={Shield}
            headerIconShellClassName="bg-sky-500/10 text-sky-400 ring-sky-500/25"
          />
        </section>
      ) : null}

      <InviteEmailForm
        onSend={sendInvitations}
        sending={sending}
        disabled={paywallStatus?.requires_payment}
        initialEmail={presetInviteEmail}
      />

      <div className={cn(TEAM_PANEL, 'pb-2')}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.04] px-5 py-3.5">
          <div>
            <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Team activity</h3>
            <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">
              Roster, outstanding invites, and send history
            </p>
          </div>
          <Link
            href="/team"
            className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
          >
            Full team view →
          </Link>
        </div>

        <div
          className="flex gap-1 border-b border-[color:var(--line2)] px-5"
          role="tablist"
          aria-label="Activity views"
        >
          {ACTIVITY_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activityTab === tab.id;
            const count =
              tab.id === 'roster'
                ? rosterMembers.length
                : tab.id === 'pending'
                  ? pendingInvites.length
                  : recentInvites.length;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActivityTab(tab.id)}
                className={cn(
                  'relative -mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-[12px] font-semibold transition-colors',
                  selected
                    ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                    : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                <Icon className="size-3.5 shrink-0 opacity-90" aria-hidden />
                {tab.label}
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                    selected
                      ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]'
                      : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
                  )}
                >
                  {pageLoading ? '—' : count}
                </span>
              </button>
            );
          })}
        </div>

        {activityTab === 'roster' ? (
          <ActivityList
            items={rosterMembers}
            pageSize={ROSTER_PAGE_SIZE}
            page={rosterPage.page}
            totalPages={rosterPage.totalPages}
            onPageChange={rosterPage.setPage}
            loading={pageLoading}
            showPaginationWhenEmpty
            empty={
              <div className="text-center">
                <Users className="mx-auto mb-2 size-6 text-[color:var(--t3)]" />
                <p className="text-[13px] font-medium text-[color:var(--t2)]">No teammates yet</p>
                <button
                  type="button"
                  onClick={focusInviteForm}
                  className="mt-3 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
                >
                  Send first invite
                </button>
              </div>
            }
          >
            <ul className="divide-y divide-white/[0.03]">
              {rosterPage.slice.map((member) => (
                <li
                  key={member.id}
                  className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[color:var(--s3)]/40"
                >
                  <div
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-[color:var(--line2)]"
                    style={{
                      background: 'color-mix(in oklab, var(--blue) 15%, var(--s3))',
                      color: 'var(--blue)',
                    }}
                  >
                    {memberInitials(member.full_name || member.email)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                      {member.full_name || member.email}
                    </p>
                    <p className="truncate text-[11px] text-[color:var(--t3)]">{member.email}</p>
                  </div>
                  <span className="hidden shrink-0 rounded-md border border-[color:var(--line2)] px-2 py-[2px] text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)] sm:inline">
                    {roleLabel(member.role)}
                  </span>
                  <span className="shrink-0 rounded-md border border-[color:color-mix(in_oklab,var(--blue)_30%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] px-2 py-[2px] text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                    Active
                  </span>
                </li>
              ))}
            </ul>
          </ActivityList>
        ) : null}

        {activityTab === 'pending' ? (
          <ActivityList
            items={pendingInvites}
            pageSize={PENDING_PAGE_SIZE}
            page={pendingPage.page}
            totalPages={pendingPage.totalPages}
            onPageChange={pendingPage.setPage}
            loading={pageLoading}
            emptyPlacement="top"
            showPaginationWhenEmpty
            empty={
              <p className="max-w-sm text-center text-[13px] leading-relaxed text-[color:var(--t3)]">
                No pending invites — everyone invited has joined, or you haven&apos;t sent any yet.
              </p>
            }
          >
            <ul className="divide-y divide-white/[0.03]">
              {pendingPage.slice.map((invite) => (
                <li
                  key={invite.id}
                  className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[color:var(--s3)]/30"
                >
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]">
                    <Clock className="size-3 text-[color:var(--t3)]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-[color:var(--t1)]">
                      {invite.email}
                    </p>
                    <p className="truncate text-[11px] text-[color:var(--t3)]">
                      {roleLabel(invite.role || 'salesrep')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleResend(invite.id)}
                      disabled={!!resendingId || sending}
                      className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] p-1.5 text-[color:var(--t1)] hover:bg-[color:var(--s1)] disabled:opacity-50"
                      title="Resend"
                    >
                      <Send className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevoke(invite.id)}
                      disabled={!!revokingId}
                      className="rounded-md border border-red-500/25 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/15 disabled:opacity-50"
                      title="Revoke"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </ActivityList>
        ) : null}

        {activityTab === 'recent' ? (
          <ActivityList
            items={recentInvites}
            pageSize={RECENT_PAGE_SIZE}
            page={recentPage.page}
            totalPages={recentPage.totalPages}
            onPageChange={recentPage.setPage}
            loading={pageLoading}
            showPaginationWhenEmpty
            empty={
              <p className="text-center text-[12px] text-[color:var(--t3)]">No invite history yet.</p>
            }
          >
            <ul className="divide-y divide-white/[0.03]">
              {recentPage.slice.map((invite) => (
                <li
                  key={invite.id}
                  className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[color:var(--s3)]/30"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12px] font-medium text-[color:var(--t1)]">
                      {invite.email}
                    </p>
                    <p className="truncate text-[10px] text-[color:var(--t3)]">
                      {new Date(invite.created_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}{' '}
                      · {roleLabel(invite.role || 'salesrep')}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-md border px-2 py-[2px] text-[10px] font-semibold capitalize',
                      inviteStatusClass(invitationDisplayStatus(invite)),
                    )}
                  >
                    {invitationDisplayStatus(invite)}
                  </span>
                </li>
              ))}
            </ul>
          </ActivityList>
        ) : null}
      </div>

      {paywallStatus?.requires_payment ? (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-5 py-4">
          <div className="flex gap-2">
            <Shield className="mt-0.5 size-4 shrink-0 text-amber-400" />
            <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
              {paywallStatus.message || 'Upgrade your plan to invite more team members.'}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
