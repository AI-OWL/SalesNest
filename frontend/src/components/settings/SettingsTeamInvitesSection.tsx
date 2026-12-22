'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Loader2, Mail, Send, UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import {
  SETTINGS_FIELD_LABEL,
  SETTINGS_INPUT_CLASS,
  SETTINGS_PANEL,
  SETTINGS_PRIMARY_BUTTON,
  SETTINGS_SELECT_CONTENT,
  SETTINGS_SELECT_ITEM,
  SETTINGS_SELECT_TRIGGER,
} from '@/components/settings/settingsFormTokens';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { isInvitationPending } from '@/features/invitations/api';
import { getTeamMembers, type TeamMember } from '@/features/settings/api';
import { useInvitationsStore } from '@/store/invitationsStore';
import { cn } from '@/lib/utils';

const MEMBERS_PAGE_SIZE = 8;
const MEMBERS_LIST_MIN_HEIGHT_PX = 280;

type ActiveTab = 'members' | 'pending';

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    salesrep: 'Sales rep',
    rep: 'Sales rep',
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

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function usePagedList<T>(items: T[], pageSize: number) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize) || 1);

  const slice = useMemo(() => {
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, page, pageSize]);

  useEffect(() => { setPage(1); }, [items.length, pageSize]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  return { page, setPage, totalPages, slice };
}

const COL_MEMBERS = 'grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_80px]';
const COL_PENDING = 'grid-cols-[minmax(0,1fr)_80px_148px]';

function ColHeaders({ variant }: { variant: 'members' | 'pending' }) {
  return (
    <div
      className={cn(
        'grid items-center gap-3 border-b border-[color:var(--line2)] px-5 py-2',
        variant === 'members' ? COL_MEMBERS : COL_PENDING,
      )}
    >
      {variant === 'members' ? (
        <>
          <span className="text-sn-xs font-medium text-[color:var(--t3)]">Name</span>
          <span className="text-sn-xs font-medium text-[color:var(--t3)]">Email</span>
          <span className="text-sn-xs font-medium text-[color:var(--t3)]">Role</span>
        </>
      ) : (
        <>
          <span className="text-sn-xs font-medium text-[color:var(--t3)]">Email</span>
          <span className="text-sn-xs font-medium text-[color:var(--t3)]">Role</span>
          <span className="text-sn-xs font-medium text-[color:var(--t3)]">Actions</span>
        </>
      )}
    </div>
  );
}

function MemberRow({ member }: { member: TeamMember }) {
  const name = member.full_name || member.email;
  return (
    <li
      className={cn(
        'grid items-center gap-3 px-5 py-3 transition-colors',
        'border-b border-[color:var(--line2)] last:border-b-0 hover:bg-[color:var(--s2)]/50',
        COL_MEMBERS,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-sn-xs font-semibold text-[color:var(--blue)]">
          {memberInitials(name)}
        </div>
        <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">{name}</p>
      </div>
      <p className="truncate text-sn-sm text-[color:var(--t2)]">{member.email}</p>
      <p className="text-sn-xs text-[color:var(--t2)]">{roleLabel(member.role)}</p>
    </li>
  );
}

function PendingRow({
  invite,
  onResend,
  onRevoke,
  resending,
  revoking,
}: {
  invite: { id: string; email: string; role?: string };
  onResend: () => void;
  onRevoke: () => void;
  resending: boolean;
  revoking: boolean;
}) {
  return (
    <li
      className={cn(
        'grid items-center gap-3 px-5 py-3 transition-colors',
        'border-b border-[color:var(--line2)] last:border-b-0 hover:bg-[color:var(--s2)]/50',
        COL_PENDING,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]">
          <Mail className="size-3.5 text-[color:var(--t3)]" aria-hidden />
        </div>
        <p className="truncate text-sn-sm font-medium text-[color:var(--t1)]">{invite.email}</p>
      </div>
      <p className="text-sn-xs text-[color:var(--t2)]">{roleLabel(invite.role || 'salesrep')}</p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onResend}
          disabled={resending || revoking}
          className="rounded-[7px] border border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--blue)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] disabled:opacity-50"
        >
          {resending ? 'Sending…' : 'Resend'}
        </button>
        <button
          type="button"
          onClick={onRevoke}
          disabled={revoking || resending}
          className="rounded-[7px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--t2)] transition-colors hover:border-[color:var(--r)] hover:text-[color:var(--r)] disabled:opacity-50"
        >
          {revoking ? 'Revoking…' : 'Revoke'}
        </button>
      </div>
    </li>
  );
}

export function SettingsTeamInvitesSection() {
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
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('salesrep');
  const [formError, setFormError] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('members');

  const loadMembers = useCallback(async () => {
    setMembersLoading(true);
    const { data } = await getTeamMembers();
    setMembers(data?.members ?? []);
    setMembersLoading(false);
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadMembers(), fetchInvitations(true), checkPaywall()]);
  }, [loadMembers, fetchInvitations, checkPaywall]);

  useEffect(() => { void refreshAll(); }, [refreshAll]);

  useEffect(() => {
    if (!successMessage) return;
    void loadMembers();
    const t = window.setTimeout(() => clearSuccess(), 8000);
    return () => window.clearTimeout(t);
  }, [successMessage, clearSuccess, loadMembers]);

  const rosterMembers = useMemo(() => members.filter((m) => !m.is_current_user), [members]);
  const pendingInvites = useMemo(() => invitations.filter((i) => isInvitationPending(i)), [invitations]);
  const membersPage = usePagedList(rosterMembers, MEMBERS_PAGE_SIZE);
  const loading = membersLoading || invitesLoading;
  const inviteDisabled = Boolean(paywallStatus?.requires_payment);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const first = firstName.trim();
    const last = lastName.trim();
    const trimmed = email.trim().toLowerCase();
    if (!first) { setFormError('Enter a first name.'); return; }
    if (!last) { setFormError('Enter a last name.'); return; }
    if (/\d/.test(first) || /\d/.test(last)) { setFormError('Names cannot contain numbers.'); return; }
    if (!trimmed) { setFormError('Enter an email address.'); return; }
    if (!isValidEmail(trimmed)) { setFormError('Enter a valid email address.'); return; }
    setFormError(null);
    const result = await sendInvitations([trimmed], role, undefined, [
      { email: trimmed, first_name: first, last_name: last },
    ]);
    const failed = result?.failed ?? [];
    if (failed.length > 0) { setFormError(failed.map((item) => item.error).join(' ')); return; }
    setFirstName('');
    setLastName('');
    setEmail('');
    await refreshAll();
  };

  const handleResendAll = async () => {
    await Promise.all(
      pendingInvites.map((inv) => sendInvitations([inv.email], inv.role || 'salesrep')),
    );
    await refreshAll();
  };

  const handleResend = async (inviteId: string) => {
    const invite = invitations.find((item) => item.id === inviteId);
    if (!invite) return;
    setResendingId(inviteId);
    try {
      await sendInvitations([invite.email], invite.role || 'salesrep');
      await refreshAll();
    } finally { setResendingId(null); }
  };

  const handleRevoke = async (inviteId: string) => {
    setRevokingId(inviteId);
    try {
      await revokeInvitation(inviteId);
      await refreshAll();
    } finally { setRevokingId(null); }
  };

  return (
    <div className="flex flex-col gap-6">

      {/* Invite form */}
      <div className={cn(SETTINGS_PANEL, 'overflow-hidden')}>
        <div className="border-b border-[color:var(--line2)] px-5 py-4">
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">Invite teammate</p>
        </div>
        <form onSubmit={(e) => void handleSendInvite(e)} className="px-5 py-5">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="settings-invite-first-name" className={SETTINGS_FIELD_LABEL}>
                First name
              </label>
              <Input
                id="settings-invite-first-name"
                autoComplete="given-name"
                placeholder="Jane"
                value={firstName}
                onChange={(e) => { setFirstName(e.target.value); setFormError(null); }}
                disabled={sending || inviteDisabled}
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="settings-invite-last-name" className={SETTINGS_FIELD_LABEL}>
                Last name
              </label>
              <Input
                id="settings-invite-last-name"
                autoComplete="family-name"
                placeholder="Smith"
                value={lastName}
                onChange={(e) => { setLastName(e.target.value); setFormError(null); }}
                disabled={sending || inviteDisabled}
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_148px_auto] lg:items-end">
            <div className="space-y-1.5">
              <label htmlFor="settings-invite-email" className={SETTINGS_FIELD_LABEL}>
                Email address
              </label>
              <Input
                id="settings-invite-email"
                type="email"
                autoComplete="off"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setFormError(null); }}
                disabled={sending || inviteDisabled}
                className={SETTINGS_INPUT_CLASS}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="settings-invite-role" className={SETTINGS_FIELD_LABEL}>
                Role
              </label>
              <Select value={role} onValueChange={setRole} disabled={sending || inviteDisabled}>
                <SelectTrigger
                  id="settings-invite-role"
                  className={cn(SETTINGS_SELECT_TRIGGER, 'bg-[color:var(--s3)] text-[color:var(--t1)]')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  sideOffset={4}
                  className={SETTINGS_SELECT_CONTENT}
                >
                  <SelectItem value="salesrep" className={SETTINGS_SELECT_ITEM}>
                    Sales rep
                  </SelectItem>
                  <SelectItem value="admin" className={SETTINGS_SELECT_ITEM}>
                    Admin
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              type="submit"
              disabled={sending || inviteDisabled || !email.trim() || !firstName.trim() || !lastName.trim()}
              className={cn(SETTINGS_PRIMARY_BUTTON, 'h-10 w-full lg:w-auto')}
            >
              {sending ? (
                <><Loader2 className="mr-2 size-4 animate-spin" />Sending…</>
              ) : (
                <><Send className="mr-2 size-4" />Send invite</>
              )}
            </Button>
          </div>

          {formError ? (
            <p className="mt-2 text-sn-xs text-[color:var(--r)]">{formError}</p>
          ) : null}
          {successMessage ? (
            <p className="mt-2 text-sn-xs text-[color:var(--g)]">{successMessage}</p>
          ) : null}
          {error ? (
            <p className="mt-2 text-sn-xs text-[color:var(--r)]">{error}</p>
          ) : null}
          {inviteDisabled ? (
            <p className="mt-2 text-sn-xs text-[color:var(--t2)]">
              Upgrade your plan to invite more team members.
            </p>
          ) : null}
        </form>
      </div>

      {/* Tabbed table */}
      <div className={cn(SETTINGS_PANEL, 'mt-2 overflow-hidden')}>

        {/* Tab bar */}
        <div className="flex items-center justify-between border-b border-[color:var(--line2)] px-5">
          <div className="flex">
            <button
              type="button"
              onClick={() => setActiveTab('members')}
              className={cn(
                'border-b-2 pb-3 pt-3.5 text-sn-sm font-medium transition-colors',
                'mr-4 pr-0 pl-0',
                activeTab === 'members'
                  ? 'border-[color:var(--blue)] font-semibold text-[color:var(--t1)]'
                  : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              Members
              {!loading ? (
                <span className="ml-1.5 text-sn-xs font-normal text-[color:var(--t3)]">
                  {rosterMembers.length}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={cn(
                'border-b-2 pb-3 pt-3.5 text-sn-sm font-medium transition-colors',
                'flex items-center gap-1.5',
                activeTab === 'pending'
                  ? 'border-[color:var(--blue)] font-semibold text-[color:var(--t1)]'
                  : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              Pending
              {!loading && pendingInvites.length > 0 ? (
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-sn-xs font-semibold text-amber-300">
                  {pendingInvites.length}
                </span>
              ) : null}
            </button>
          </div>
          <Link
            href="/team"
            className="inline-flex items-center gap-0.5 pb-3 pt-3.5 text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
          >
            View team
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        {/* Fixed-height tab body — height stays constant when switching tabs */}
        <div
          style={{ height: loading ? undefined : MEMBERS_LIST_MIN_HEIGHT_PX, minHeight: MEMBERS_LIST_MIN_HEIGHT_PX }}
          className="flex flex-col overflow-hidden"
        >
          {loading ? (
            <RouteMorphLoading label="Loading team & invites" variant="embedded" />
          ) : null}

          {/* Members tab */}
          {!loading && activeTab === 'members' ? (
            rosterMembers.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center px-5">
                <div className="flex size-10 items-center justify-center rounded-full bg-[color:var(--s2)]">
                  <Users className="size-5 text-[color:var(--t3)]" />
                </div>
                <p className="mt-3 text-sn-sm font-medium text-[color:var(--t1)]">No teammates yet</p>
                <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
                  Send an invite to add your first member.
                </p>
              </div>
            ) : (
              <div className="flex flex-1 flex-col overflow-hidden">
                <ColHeaders variant="members" />
                <ul className="sn-scrollbar-none flex-1 overflow-y-auto">
                  {membersPage.slice.map((member) => (
                    <MemberRow key={member.id} member={member} />
                  ))}
                </ul>
                <div className="border-t border-[color:var(--line2)]">
                  <DataTablePagination
                    currentPage={membersPage.page}
                    totalPages={membersPage.totalPages}
                    totalItems={rosterMembers.length}
                    itemsPerPage={MEMBERS_PAGE_SIZE}
                    onPageChange={membersPage.setPage}
                    showWhenEmpty
                  />
                </div>
              </div>
            )
          ) : null}

          {/* Pending tab */}
          {!loading && activeTab === 'pending' ? (
            pendingInvites.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center text-center px-5">
                <div className="flex size-10 items-center justify-center rounded-full bg-[color:var(--s2)]">
                  <UserPlus className="size-5 text-[color:var(--t3)]" />
                </div>
                <p className="mt-3 text-sn-sm font-medium text-[color:var(--t1)]">No pending invites</p>
                <p className="mt-1 text-sn-xs text-[color:var(--t2)]">
                  All invites have been accepted.
                </p>
              </div>
            ) : (
              <div className="flex flex-1 flex-col overflow-hidden">
                <ColHeaders variant="pending" />
                <ul className="sn-scrollbar-none flex-1 overflow-y-auto">
                  {pendingInvites.map((invite) => (
                    <PendingRow
                      key={invite.id}
                      invite={invite}
                      onResend={() => void handleResend(invite.id)}
                      onRevoke={() => void handleRevoke(invite.id)}
                      resending={resendingId === invite.id}
                      revoking={revokingId === invite.id}
                    />
                  ))}
                </ul>
                <div className="flex items-center justify-between border-t border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-3">
                  <p className="text-sn-xs text-[color:var(--t2)]">
                    {pendingInvites.length} invite{pendingInvites.length === 1 ? '' : 's'} awaiting acceptance
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleResendAll()}
                    disabled={sending}
                    className="text-sn-xs font-semibold text-[color:var(--blue)] hover:underline disabled:opacity-50"
                  >
                    Resend all
                  </button>
                </div>
              </div>
            )
          ) : null}

        </div>

      </div>
    </div>
  );
}