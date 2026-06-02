'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Link2,
  MailPlus,
  Send,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { useInvitationsStore } from '@/store/invitationsStore';
import { TeamInviteModal } from '@/features/invitations/components/TeamInviteModal';
import { getTeamMembers, type TeamMember } from '@/features/settings/api';
import { isRepRole } from '@/features/team/teamMemberUtils';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';

const ROSTER_PAGE_SIZE = 8;
const PENDING_PAGE_SIZE = 8;
const RECENT_PAGE_SIZE = 8;
const LIST_BODY_HEIGHT_PX = 360;

type ActivityTab = 'roster' | 'pending' | 'recent';

interface TeamInvitesWorkspaceProps {
  presetInviteEmail?: string | null;
  showHeader?: boolean;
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
  return 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t3)]';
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

type PaginatedListPanelProps = {
  title: string;
  subtitle: string;
  headerExtra?: ReactNode;
  items: unknown[];
  pageSize: number;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  loading?: boolean;
  empty: ReactNode;
  children: ReactNode;
  className?: string;
  /** List + pagination only — for use inside a parent panel (e.g. tabbed activity). */
  embedded?: boolean;
  /** Vertical placement of the empty state message. */
  emptyPlacement?: 'center' | 'top';
  /** Show pagination footer even when the list is empty (0 items). */
  showPaginationWhenEmpty?: boolean;
};

function PaginatedListPanel({
  title,
  subtitle,
  headerExtra,
  items,
  pageSize,
  page,
  totalPages,
  onPageChange,
  loading,
  empty,
  children,
  className,
  embedded = false,
  emptyPlacement = 'center',
  showPaginationWhenEmpty = false,
}: PaginatedListPanelProps) {
  const showHeader = Boolean(title || subtitle || headerExtra);

  return (
    <section
      className={cn(
        embedded
          ? 'flex min-h-0 flex-col overflow-hidden'
          : cn(ENTERPRISE_SURFACE_PANEL, 'flex h-full min-h-0 flex-col overflow-hidden'),
        className,
      )}
    >
      {showHeader ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div>
            {title ? (
              <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">{title}</h2>
            ) : null}
            {subtitle ? (
              <p className={cn('text-[12px] text-[color:var(--t2)]', title && 'mt-0.5')}>{subtitle}</p>
            ) : null}
          </div>
          {headerExtra}
        </div>
      ) : null}

      <div
        className="min-h-0 flex-1 overflow-y-auto sn-scrollbar-none"
        style={{ minHeight: LIST_BODY_HEIGHT_PX }}
      >
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: pageSize }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-[color:var(--s2)]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div
            className={cn(
              'flex h-full justify-center px-4',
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
    </section>
  );
}

function InviteMethodCard({
  icon: Icon,
  title,
  hint,
  badge,
  children,
}: {
  icon: typeof MailPlus;
  title: string;
  hint: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <article
      className={cn(
        ENTERPRISE_SURFACE_PANEL,
        'flex flex-col gap-4 p-5 transition-colors hover:border-[color:rgba(255,255,255,0.08)]',
      )}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s2)] ring-1 ring-[color:var(--line2)]">
          <Icon className="size-5 text-[color:var(--blue)]" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">{title}</h2>
            {badge ? (
              <span className="rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_28%,transparent)]">
                {badge}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{hint}</p>
        </div>
      </div>
      {children}
    </article>
  );
}

export function TeamInvitesWorkspace({
  presetInviteEmail = null,
  showHeader = true,
}: TeamInvitesWorkspaceProps) {
  const router = useRouter();
  const {
    invitations,
    inviteLinks,
    paywallStatus,
    sending,
    loading: invitesLoading,
    error,
    successMessage,
    fetchInvitations,
    sendInvitations,
    createInviteLink,
    revokeInvitation,
    checkPaywall,
    clearSuccess,
  } = useInvitationsStore();

  const [members, setMembers] = useState<TeamMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [copied, setCopied] = useState(false);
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
    const e = presetInviteEmail?.trim();
    if (!e) return;
    setShowModal(true);
  }, [presetInviteEmail]);

  useEffect(() => {
    if (!successMessage) return;
    void loadMembers();
    const t = window.setTimeout(() => clearSuccess(), 9000);
    return () => window.clearTimeout(t);
  }, [successMessage, clearSuccess, loadMembers]);

  const goBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
      return;
    }
    router.push('/team');
  }, [router]);

  const pendingInvites = useMemo(
    () => invitations.filter((i) => i.status === 'pending'),
    [invitations],
  );
  const recentInvites = useMemo(
    () =>
      [...invitations]
        .filter((i) => i.invite_type === 'email')
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [invitations],
  );
  const latestInviteLink = inviteLinks[0]?.url ?? '';
  const activeInviteLinkCount = useMemo(
    () => inviteLinks.filter((link) => link.active).length,
    [inviteLinks],
  );
  const rosterMembers = useMemo(
    () => members.filter((m) => !m.is_current_user),
    [members],
  );
  const repCount = useMemo(() => members.filter((m) => isRepRole(m.role)).length, [members]);

  const rosterPage = usePagedList(rosterMembers, ROSTER_PAGE_SIZE);
  const pendingPage = usePagedList(pendingInvites, PENDING_PAGE_SIZE);
  const recentPage = usePagedList(recentInvites, RECENT_PAGE_SIZE);

  const pageLoading = membersLoading || invitesLoading;

  const handleResend = async (inviteId: string) => {
    const invite = invitations.find((item) => item.id === inviteId);
    if (!invite) return;
    setResendingId(inviteId);
    try {
      await sendInvitations([invite.email], invite.role || 'salesrep', invite.hatch_required);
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

  const copyLink = async () => {
    if (!latestInviteLink) return;
    await navigator.clipboard.writeText(latestInviteLink);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="space-y-8">
      {showHeader ? (
        <header className="space-y-5 border-b border-[color:var(--line)] pb-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 items-start gap-3">
              <TrainingFlowBackButton
                onBack={goBack}
                tone="subtle"
                ariaLabel="Back to team"
                className="mt-1 shrink-0"
              />
              <div className="min-w-0">
                <Link
                  href="/team"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--blue)]"
                >
                  <ArrowLeft className="size-3" aria-hidden />
                  Team
                </Link>
                <h1 className="mt-2 text-[clamp(1.35rem,2.8vw,1.85rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                  Invite teammates
                </h1>
                <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-[color:var(--t2)]">
                  Send email invites with login credentials, or share a link. Reps appear on your
                  roster after they accept and join your workspace.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] bg-[color:var(--blue)] px-5 text-[13px] font-semibold text-white shadow-[0_4px_20px_color-mix(in_oklab,var(--blue)_35%,transparent)] transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <MailPlus className="size-4" aria-hidden />
              Invite member
            </button>
          </div>
        </header>
      ) : null}

      {successMessage ? (
        <div
          className="flex items-start gap-3 rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] px-4 py-3.5 text-[13px] text-[color:var(--t1)]"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" />
          <p className="flex-1 leading-snug">{successMessage}</p>
          <button
            type="button"
            onClick={() => clearSuccess()}
            className="shrink-0 rounded-md p-1 text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            aria-label="Dismiss"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-[13px] text-red-300">
          {error}
        </div>
      ) : null}

      <section aria-label="Invite overview" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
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
          title="Pending"
          valueDisplay={pageLoading ? '—' : String(pendingInvites.length)}
          deltaDisplay="—"
          tone="neutral"
          comparisonLead="awaiting accept"
          priorDisplay="Email invites"
          headerIcon={Clock}
          headerIconShellClassName="bg-amber-500/10 text-amber-300 ring-amber-500/25"
        />
        <WorkspaceKpiStatisticCard
          title="Invite links"
          valueDisplay={pageLoading ? '—' : String(activeInviteLinkCount)}
          deltaDisplay="—"
          tone="neutral"
          comparisonLead="active shareable URLs"
          priorDisplay={latestInviteLink ? 'Link ready to copy' : 'Generate in modal'}
          headerIcon={Link2}
          headerIconShellClassName="bg-emerald-500/10 text-emerald-300 ring-emerald-500/25"
        />
      </section>

      <section aria-label="Ways to invite" className="space-y-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Add teammates</h2>
          <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
            Email is best for new reps — they get credentials and set a password on first sign-in.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <InviteMethodCard
            icon={MailPlus}
            title="Invite by email"
            hint="Login credentials sent to their inbox"
            badge="Recommended"
          >
            <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
              We send a temporary password. They choose a new one when they sign in for the first
              time.
            </p>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-[10px] bg-[color:var(--blue)] py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_16px_color-mix(in_oklab,var(--blue)_30%,transparent)] transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <MailPlus className="size-4" aria-hidden />
              Compose invite
            </button>
          </InviteMethodCard>

          <InviteMethodCard
            icon={Link2}
            title="Shareable link"
            hint="Anyone with the link can request access"
          >
            <input
              readOnly
              value={latestInviteLink}
              placeholder="No link yet — create one in the invite dialog"
              className="h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[12px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void copyLink()}
                disabled={!latestInviteLink}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] py-2.5 text-[13px] font-semibold text-[color:var(--t1)] transition-colors hover:border-[color:rgba(255,255,255,0.12)] disabled:opacity-40"
              >
                {copied ? <Check className="size-4 text-[color:var(--blue)]" /> : <Copy className="size-4" />}
                {copied ? 'Copied' : 'Copy link'}
              </button>
              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] hover:border-[color:rgba(255,255,255,0.12)]"
              >
                New link
              </button>
            </div>
          </InviteMethodCard>
        </div>
      </section>

      <section aria-label="Team activity" className={cn(ENTERPRISE_SURFACE_PANEL, 'overflow-hidden')}>
        <div className="border-b border-[color:var(--line2)] px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Team activity</h2>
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
          <div
            className="mt-4 inline-flex w-full max-w-full flex-wrap gap-1 rounded-[10px] bg-[color:var(--s2)] p-1 ring-1 ring-[color:var(--line2)] sm:w-auto"
            role="tablist"
            aria-label="Activity views"
          >
            {(
              [
                { id: 'roster' as const, label: 'Roster', count: rosterMembers.length },
                { id: 'pending' as const, label: 'Pending', count: pendingInvites.length },
                { id: 'recent' as const, label: 'History', count: recentInvites.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activityTab === tab.id}
                onClick={() => setActivityTab(tab.id)}
                className={cn(
                  'inline-flex min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-[12px] font-semibold transition-colors sm:flex-none sm:px-4',
                  activityTab === tab.id
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm ring-1 ring-[color:var(--line2)]'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                    activityTab === tab.id
                      ? 'bg-[color:color-mix(in_oklab,var(--blue)_15%,transparent)] text-[color:var(--blue)]'
                      : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
                  )}
                >
                  {pageLoading ? '—' : tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {activityTab === 'roster' ? (
          <PaginatedListPanel
            embedded
            showPaginationWhenEmpty
            title=""
            subtitle=""
            items={rosterMembers}
            pageSize={ROSTER_PAGE_SIZE}
            page={rosterPage.page}
            totalPages={rosterPage.totalPages}
            onPageChange={rosterPage.setPage}
            loading={pageLoading}
            empty={
              <div className="text-center">
                <Users className="mx-auto mb-2 size-6 text-[color:var(--t3)]" />
                <p className="text-[13px] font-medium text-[color:var(--t2)]">No teammates yet</p>
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  className="mt-3 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
                >
                  Send first invite
                </button>
              </div>
            }
          >
            <ul className="divide-y divide-white/[0.04]">
              {rosterPage.slice.map((member) => (
                <li
                  key={member.id}
                  className="flex h-14 items-center gap-3 px-5 transition-colors hover:bg-[color:var(--s2)]/50"
                >
                  <div
                    className="flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1 ring-[color:var(--line2)]"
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
                  <span className="hidden shrink-0 rounded-md border border-[color:var(--line2)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)] sm:inline">
                    {roleLabel(member.role)}
                  </span>
                  <span className="shrink-0 rounded-md border border-[color:color-mix(in_oklab,var(--blue)_30%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                    Active
                  </span>
                </li>
              ))}
            </ul>
          </PaginatedListPanel>
        ) : null}

        {activityTab === 'pending' ? (
          <PaginatedListPanel
            embedded
            showPaginationWhenEmpty
            emptyPlacement="top"
            title=""
            subtitle=""
            items={pendingInvites}
            pageSize={PENDING_PAGE_SIZE}
            page={pendingPage.page}
            totalPages={pendingPage.totalPages}
            onPageChange={pendingPage.setPage}
            loading={pageLoading}
            empty={
              <p className="max-w-sm text-center text-[13px] leading-relaxed text-[color:var(--t3)]">
                No pending invites — everyone invited has joined, or you haven&apos;t sent any yet.
              </p>
            }
          >
            <ul className="divide-y divide-white/[0.04]">
              {pendingPage.slice.map((invite) => (
                <li
                  key={invite.id}
                  className="flex h-14 items-center gap-3 px-5 transition-colors hover:bg-[color:var(--s2)]/30"
                >
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)]">
                    <Clock className="size-4 text-amber-400/80" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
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
                      className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5 text-[color:var(--t1)] hover:border-[color:rgba(255,255,255,0.14)] disabled:opacity-50"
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
          </PaginatedListPanel>
        ) : null}

        {activityTab === 'recent' ? (
          <PaginatedListPanel
            embedded
            showPaginationWhenEmpty
            title=""
            subtitle=""
            items={recentInvites}
            pageSize={RECENT_PAGE_SIZE}
            page={recentPage.page}
            totalPages={recentPage.totalPages}
            onPageChange={recentPage.setPage}
            loading={pageLoading}
            empty={
              <p className="text-center text-[12px] text-[color:var(--t3)]">No invite history yet.</p>
            }
          >
            <ul className="divide-y divide-white/[0.04]">
              {recentPage.slice.map((invite) => (
                <li
                  key={invite.id}
                  className="flex h-14 items-center gap-3 px-5 transition-colors hover:bg-[color:var(--s2)]/30"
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
                      'shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold capitalize',
                      inviteStatusClass(invite.status),
                    )}
                  >
                    {invite.status}
                  </span>
                </li>
              ))}
            </ul>
          </PaginatedListPanel>
        ) : null}
      </section>

      {paywallStatus?.requires_payment ? (
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'border-amber-500/20 px-5 py-4')}>
          <div className="flex gap-2">
            <Shield className="mt-0.5 size-4 shrink-0 text-amber-400" />
            <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
              {paywallStatus.message || 'Upgrade your plan to invite more team members.'}
            </p>
          </div>
        </div>
      ) : null}

      <TeamInviteModal
        open={showModal}
        onClose={() => setShowModal(false)}
        sending={sending}
        initialEmail={presetInviteEmail}
        onSendInvites={sendInvitations}
        onCreateInviteLink={createInviteLink}
        onSendSuccess={() => void refreshAll()}
      />
    </div>
  );
}
