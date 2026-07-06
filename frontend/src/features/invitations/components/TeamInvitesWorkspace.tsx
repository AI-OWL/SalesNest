'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  History,
  Send,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import {
  SETTINGS_PANEL,
} from '@/components/settings/settingsFormTokens';
import { useInvitationsStore } from '@/store/invitationsStore';
import { InviteEmailForm } from '@/features/invitations/components/InviteEmailForm';
import { invitationDisplayStatus, isInvitationPending } from '@/features/invitations/api';
import { getTeamMembers, type TeamMember } from '@/features/settings/api';
import { formatRoleLabel, isRepRole } from '@/features/team/teamMemberUtils';
import { cn } from '@/lib/utils';

const ROSTER_PAGE_SIZE = 8;
const PENDING_PAGE_SIZE = 8;
const RECENT_PAGE_SIZE = 8;
const ACTIVITY_LIST_HEIGHT_PX = 360;
const EMBEDDED_LIST_MAX_HEIGHT_PX = 280;

const TEAM_PANEL = 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]';

type ActivityTab = 'roster' | 'pending' | 'recent';

interface TeamInvitesWorkspaceProps {
  presetInviteEmail?: string | null;
  showHeader?: boolean;
  /** Tighter layout for settings modal / settings page (no standalone page padding). */
  embedded?: boolean;
}

const roleLabel = formatRoleLabel;

function memberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase();
}

function inviteStatusClass(status: string): string {
  if (status === 'accepted') {
    return 'border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]';
  }
  if (status === 'pending') {
    return 'border-[color:color-mix(in_oklab,var(--a)_30%,transparent)] bg-[color:color-mix(in_oklab,var(--a)_10%,transparent)] text-[color:var(--a)]';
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
  listMaxHeight?: number;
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
  listMaxHeight = ACTIVITY_LIST_HEIGHT_PX,
  children,
}: ActivityListProps) {
  return (
    <div className="flex min-h-0 flex-col">
      <div
        className="sn-scrollbar-none overflow-y-auto"
        style={{ maxHeight: listMaxHeight }}
      >
        {loading ? (
          <div className="divide-y divide-[color:var(--line2)]">
            {Array.from({ length: Math.min(pageSize, 5) }).map((_, i) => (
              <div key={i} className="h-[52px] animate-pulse bg-[color:var(--s3)]/40 px-5" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div
            className={cn(
              'flex min-h-[140px] justify-center px-5 py-8',
              emptyPlacement === 'top' ? 'items-start pt-10' : 'items-center',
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

const EMBEDDED_ACTIVITY_TABS = ACTIVITY_TABS.filter((tab) => tab.id !== 'recent');

function SettingsPanel({
  title,
  description,
  right,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(SETTINGS_PANEL, 'overflow-hidden', className)}>
      <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] px-5 py-4">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</p>
          {description ? (
            <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{description}</p>
          ) : null}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

function CompactStat({
  label,
  value,
  loading,
}: {
  label: string;
  value: string;
  loading?: boolean;
}) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3">
      <p className="text-[11px] font-medium text-[color:var(--t2)]">{label}</p>
      <p className="mt-1 text-[20px] font-bold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
        {loading ? '—' : value}
      </p>
    </div>
  );
}

function MemberAvatar({ name }: { name: string }) {
  return (
    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[11px] font-bold text-[color:var(--blue)] ring-1 ring-[color:var(--line2)]">
      {memberInitials(name)}
    </div>
  );
}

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
  const activityTabs = embedded ? EMBEDDED_ACTIVITY_TABS : ACTIVITY_TABS;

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

  const alerts = (
    <>
      {successMessage ? (
        <div
          className="flex items-start gap-3 rounded-[10px] border border-[color:color-mix(in_oklab,var(--blue)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-4 py-3"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" />
          <p className="flex-1 text-[12px] leading-relaxed text-[color:var(--t1)]">{successMessage}</p>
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
        <div className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--r)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] px-4 py-3 text-[12px] text-[color:var(--r)]">
          {error}
        </div>
      ) : null}
    </>
  );

  const rosterList = (
    <ActivityList
      items={rosterMembers}
      pageSize={ROSTER_PAGE_SIZE}
      page={rosterPage.page}
      totalPages={rosterPage.totalPages}
      onPageChange={rosterPage.setPage}
      loading={pageLoading}
      showPaginationWhenEmpty
      listMaxHeight={embedded ? EMBEDDED_LIST_MAX_HEIGHT_PX : ACTIVITY_LIST_HEIGHT_PX}
      empty={
        <div className="text-center">
          <Users className="mx-auto mb-2 size-6 text-[color:var(--t3)]" />
          <p className="text-[13px] font-medium text-[color:var(--t1)]">No teammates yet</p>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">Send an invite to add your first member.</p>
          <button
            type="button"
            onClick={focusInviteForm}
            className="mt-3 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
          >
            Invite someone
          </button>
        </div>
      }
    >
      <ul className="divide-y divide-[color:var(--line2)]">
        {rosterPage.slice.map((member) => (
          <li
            key={member.id}
            className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[color:var(--s3)]/50"
          >
            <MemberAvatar name={member.full_name || member.email} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                {member.full_name || member.email}
              </p>
              <p className="truncate text-[11px] text-[color:var(--t2)]">{member.email}</p>
            </div>
            <span className="hidden shrink-0 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)] sm:inline">
              {roleLabel(member.role)}
            </span>
            <span className="shrink-0 rounded-full border border-[color:var(--gb)] bg-[color:var(--gt)] px-2.5 py-0.5 text-[10px] font-semibold text-[color:var(--g)]">
              Active
            </span>
          </li>
        ))}
      </ul>
    </ActivityList>
  );

  const pendingList = (
    <ActivityList
      items={pendingInvites}
      pageSize={PENDING_PAGE_SIZE}
      page={pendingPage.page}
      totalPages={pendingPage.totalPages}
      onPageChange={pendingPage.setPage}
      loading={pageLoading}
      emptyPlacement="top"
      showPaginationWhenEmpty
      listMaxHeight={embedded ? EMBEDDED_LIST_MAX_HEIGHT_PX : ACTIVITY_LIST_HEIGHT_PX}
      empty={
        <p className="max-w-sm text-center text-[12px] leading-relaxed text-[color:var(--t2)]">
          No pending invites. Everyone invited has joined, or you haven&apos;t sent any yet.
        </p>
      }
    >
      <ul className="divide-y divide-[color:var(--line2)]">
        {pendingPage.slice.map((invite) => (
          <li
            key={invite.id}
            className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[color:var(--s3)]/50"
          >
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)]">
              <Clock className="size-3.5 text-[color:var(--t2)]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{invite.email}</p>
              <p className="truncate text-[11px] text-[color:var(--t2)]">{roleLabel(invite.role || 'salesrep')}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleResend(invite.id)}
                disabled={!!resendingId || sending}
                className="inline-flex items-center gap-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-1.5 text-[11px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)] disabled:opacity-50"
                title="Resend invite"
              >
                <Send className="size-3" />
                <span className="hidden sm:inline">Resend</span>
              </button>
              <button
                type="button"
                onClick={() => handleRevoke(invite.id)}
                disabled={!!revokingId}
                className="rounded-lg border border-[color:color-mix(in_oklab,var(--r)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--r)_8%,var(--s2))] p-1.5 text-[color:var(--r)] hover:bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] disabled:opacity-50"
                title="Revoke invite"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </ActivityList>
  );

  const recentList = (
    <ActivityList
      items={recentInvites}
      pageSize={RECENT_PAGE_SIZE}
      page={recentPage.page}
      totalPages={recentPage.totalPages}
      onPageChange={recentPage.setPage}
      loading={pageLoading}
      showPaginationWhenEmpty
      listMaxHeight={embedded ? EMBEDDED_LIST_MAX_HEIGHT_PX : ACTIVITY_LIST_HEIGHT_PX}
      empty={
        <p className="text-center text-[12px] text-[color:var(--t2)]">No invite history yet.</p>
      }
    >
      <ul className="divide-y divide-[color:var(--line2)]">
        {recentPage.slice.map((invite) => (
          <li
            key={invite.id}
            className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[color:var(--s3)]/50"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{invite.email}</p>
              <p className="truncate text-[11px] text-[color:var(--t2)]">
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
    </ActivityList>
  );

  const activityPanelBody = pageLoading ? (
    <div
      className="flex flex-col"
      style={{
        minHeight: embedded ? EMBEDDED_LIST_MAX_HEIGHT_PX + 52 : ACTIVITY_LIST_HEIGHT_PX + 52,
      }}
      aria-busy="true"
      aria-live="polite"
    >
      <RouteMorphLoading label="Loading team activity" variant="embedded" />
    </div>
  ) : (
    <>
      <div
        className="-mb-px flex gap-1 border-b border-[color:var(--line2)] px-5"
        role="tablist"
        aria-label="Team views"
      >
        {activityTabs.map((tab) => {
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
                'inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-[12px] font-semibold transition-colors',
                selected
                  ? 'border-[color:var(--blue)] text-[color:var(--blue)]'
                  : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden />
              {tab.label}
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                  selected
                    ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)]'
                    : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {activityTab === 'roster' ? rosterList : null}
      {activityTab === 'pending' ? pendingList : null}
      {activityTab === 'recent' && !embedded ? recentList : null}
    </>
  );

  const paywallNotice = paywallStatus?.requires_payment ? (
    <div className="rounded-[10px] border border-[color:color-mix(in_oklab,var(--a)_25%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_6%,var(--s2))] px-4 py-3">
      <div className="flex gap-2.5">
        <Shield className="mt-0.5 size-4 shrink-0 text-[color:var(--a)]" />
        <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
          {paywallStatus.message || 'Upgrade your plan to invite more team members.'}
        </p>
      </div>
    </div>
  ) : null;

  if (embedded) {
    return (
      <div className="flex flex-col gap-[14px]">
        {alerts}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <CompactStat label="Team members" value={String(rosterMembers.length)} loading={pageLoading} />
          <CompactStat label="Pending invites" value={String(pendingInvites.length)} loading={pageLoading} />
          <CompactStat label="Sales reps" value={String(repCount)} loading={pageLoading} />
        </div>

        <SettingsPanel
          title="Invite teammates"
          description="Send email invites with login credentials. New members appear on your roster after they accept."
        >
          <div id="team-invite-form" className="px-5 py-5">
            <InviteEmailForm
              onSend={sendInvitations}
              sending={sending}
              disabled={paywallStatus?.requires_payment}
              initialEmail={presetInviteEmail}
              embedded
            />
          </div>
        </SettingsPanel>

        <SettingsPanel
          title="Your team"
          description="Active members and invites waiting to be accepted."
          right={
            <Link
              href="/team"
              className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
            >
              Full team
              <ChevronRight className="size-3.5" />
            </Link>
          }
        >
          {activityPanelBody}
        </SettingsPanel>

        {paywallNotice}

        <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
          Need invite history or advanced member management?{' '}
          <Link href="/team/invite" className="font-medium text-[color:var(--blue)] hover:underline">
            Open team workspace
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5 px-7 pb-10 pt-4 [font-family:var(--font-inter),system-ui,sans-serif]">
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

      {alerts}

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

      <InviteEmailForm
        onSend={sendInvitations}
        sending={sending}
        disabled={paywallStatus?.requires_payment}
        initialEmail={presetInviteEmail}
      />

      <div className={cn(TEAM_PANEL, 'overflow-hidden pb-2')}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div>
            <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">Team activity</h3>
            <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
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
        {activityPanelBody}
      </div>

      {paywallNotice}
    </div>
  );
}
