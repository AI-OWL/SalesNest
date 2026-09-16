'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, Mail, Search, UserPlus } from 'lucide-react';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { AnimatedTableRow } from '@/components/ui/animated-table';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import {
  bulkUsers,
  deactivateUser,
  inviteUser,
  resendInvite,
  updateUser,
  type SettingsAdminPayload,
  type SettingsUser,
  type UsersTab,
} from '../api';
import {
  DANGER_ZONE,
  FILTER_CHIP,
  PANEL,
  ROLE_INVITE_OPTIONS,
  ROLE_LABEL,
  STATUS_META,
  StatusPill,
  TABLE_WRAP,
  TD,
  TH,
  formatExactDate,
  formatRelativeLogin,
} from '../shared';

type SortKey = 'name' | 'email' | 'role' | 'stores' | 'status' | 'last_login';

function CostAnalysisLink({ className }: { className?: string }) {
  return (
    <Link
      href="/owner/cost-analysis"
      className={cn(
        'text-[12px] font-medium text-[color:var(--t2)] underline-offset-2 hover:text-[color:var(--t1)] hover:underline',
        className,
      )}
    >
      Open Cost Analysis
    </Link>
  );
}

function isSeatLimitMessage(message: string): boolean {
  return /plan limit|seat limit/i.test(message);
}

export function UsersRolesTab({
  data,
  onApplied,
}: {
  data: UsersTab;
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [storeFilter, setStoreFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDesc, setSortDesc] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [bulkDeactivateOpen, setBulkDeactivateOpen] = useState(false);
  const [bulkStoreId, setBulkStoreId] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = data.users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (storeFilter !== 'all' && !u.assigned_store_ids.includes(storeFilter)) return false;
      if (q) {
        const hay = `${u.name} ${u.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list = [...list].sort((a, b) => {
      const dir = sortDesc ? -1 : 1;
      const av =
        sortKey === 'email'
          ? a.email
          : sortKey === 'role'
            ? a.role
            : sortKey === 'status'
              ? a.status
              : sortKey === 'last_login'
                ? a.last_login_at || ''
                : sortKey === 'stores'
                  ? a.assigned_store_names.join(',')
                  : a.name;
      const bv =
        sortKey === 'email'
          ? b.email
          : sortKey === 'role'
            ? b.role
            : sortKey === 'status'
              ? b.status
              : sortKey === 'last_login'
                ? b.last_login_at || ''
                : sortKey === 'stores'
                  ? b.assigned_store_names.join(',')
                  : b.name;
      return String(av).localeCompare(String(bv)) * dir;
    });
    return list;
  }, [data.users, query, roleFilter, storeFilter, statusFilter, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkReassign = useMutation({
    mutationFn: async () => {
      const res = await bulkUsers({
        user_ids: [...selected],
        action: 'reassign_store',
        store_ids: bulkStoreId ? [bulkStoreId] : [],
      });
      if (res.error || !res.data) throw new Error(res.error || 'Bulk reassign failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Store assignment updated');
      setSelected(new Set());
      setBulkStoreId('');
    },
  });

  const bulkDeactivate = useMutation({
    mutationFn: async () => {
      const res = await bulkUsers({
        user_ids: [...selected],
        action: 'deactivate',
        confirmed: true,
      });
      if (res.error || !res.data) throw new Error(res.error || 'Bulk deactivate failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Access removed');
      setSelected(new Set());
      setBulkDeactivateOpen(false);
    },
  });

  const s = data.summary;

  return (
    <div className="space-y-4">
      <div className={cn(PANEL, 'flex flex-wrap items-center gap-x-4 gap-y-2')}>
        <p className="text-[13px] text-[color:var(--t1)]">
          <span className="font-semibold tabular-nums">{s.total}</span> users
          <span className="text-[color:var(--t3)]"> · </span>
          {s.headline}
        </p>
        {s.pending_invitations > 0 ? (
          <p className="text-[12px] text-[color:var(--blue)]">
            {s.pending_invitations} pending invitation{s.pending_invitations === 1 ? '' : 's'}
          </p>
        ) : null}
        {s.inactive_30d > 0 ? (
          <p className="text-[12px] text-[color:var(--t3)]">
            {s.inactive_30d} inactive 30+ days
          </p>
        ) : null}
        <p className="text-[12px] text-[color:var(--t3)]">
          Seat occupancy vs your plan is on Cost Analysis and Billing.{' '}
          <CostAnalysisLink />
        </p>
        <div className="ml-auto">
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center gap-1.5')}
          >
            <UserPlus className="size-3.5" aria-hidden />
            Invite User
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or email"
            className={cn(SETTINGS_INPUT_CLASS, 'pl-8')}
          />
        </div>
        {(
          [
            ['all', 'All roles'],
            ['owner', 'Owner'],
            ['admin', 'Admin'],
            ['salesrep', 'Salesrep'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-active={roleFilter === id}
            className={FILTER_CHIP}
            onClick={() => setRoleFilter(id)}
          >
            {label}
          </button>
        ))}
        <OwnerSelect
          value={storeFilter}
          onValueChange={setStoreFilter}
          options={[
            { value: 'all', label: 'All stores' },
            ...data.stores.map((st) => ({ value: st.id, label: st.name })),
          ]}
          size="sm"
          className="w-auto min-w-[9rem]"
        />
        <OwnerSelect
          value={statusFilter}
          onValueChange={setStatusFilter}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'active', label: 'Active' },
            { value: 'invited', label: 'Invited' },
            { value: 'suspended', label: 'Suspended' },
          ]}
          size="sm"
          className="w-auto min-w-[8rem]"
          searchPlaceholder={false}
        />
      </div>

      {selected.size > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2">
          <span className="text-[12px] font-semibold text-[color:var(--t1)]">
            {selected.size} selected
          </span>
          <OwnerSelect
            value={bulkStoreId}
            onValueChange={setBulkStoreId}
            options={[
              { value: '', label: 'Reassign store…' },
              ...data.stores.map((st) => ({ value: st.id, label: st.name })),
            ]}
            size="sm"
            className="w-auto min-w-[10rem]"
          />
          <button
            type="button"
            disabled={!bulkStoreId || bulkReassign.isPending}
            className={SETTINGS_PRIMARY_BUTTON}
            onClick={() => bulkReassign.mutate()}
          >
            Apply store
          </button>
          <button
            type="button"
            className="rounded-xl border border-[color:var(--r)]/40 px-3 py-2 text-[12px] font-semibold text-[color:var(--r)]"
            onClick={() => setBulkDeactivateOpen(true)}
          >
            Deactivate
          </button>
        </div>
      ) : null}

      <div className={TABLE_WRAP}>
        <table className="w-full min-w-[720px] border-collapse">
          <thead className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <span className="sr-only">Select</span>
              </th>
              {(
                [
                  ['name', 'Name'],
                  ['email', 'Email'],
                  ['role', 'Role'],
                  ['stores', 'Assigned Store(s)'],
                  ['status', 'Status'],
                  ['last_login', 'Last Login'],
                ] as const
              ).map(([key, label]) => (
                <th key={key} className={TH} onClick={() => toggleSort(key)}>
                  {label}
                  {sortKey === key ? (sortDesc ? ' ↓' : ' ↑') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((u, index) => {
              const meta = STATUS_META[u.status] || STATUS_META.active;
              const open = expandedId === u.id;
              return (
                <UserRow
                  key={u.id}
                  index={index}
                  user={u}
                  meta={meta}
                  open={open}
                  selected={selected.has(u.id)}
                  stores={data.stores}
                  onToggleSelect={() => toggleSelect(u.id)}
                  onToggleExpand={() => setExpandedId(open ? null : u.id)}
                  onApplied={onApplied}
                />
              );
            })}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-[13px] text-[color:var(--t3)]">
                  No users match these filters.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <InviteUserDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        stores={data.stores}
        onApplied={onApplied}
      />

      <ConfirmModal
        open={bulkDeactivateOpen}
        onOpenChange={setBulkDeactivateOpen}
        title="Deactivate selected users?"
        description="This will immediately remove access for the selected people. Their historical coaching and training data will be retained."
        confirmLabel="Remove access"
        confirmVariant="destructive"
        onConfirm={() => bulkDeactivate.mutate()}
      />
    </div>
  );
}

function UserRow({
  index,
  user,
  meta,
  open,
  selected,
  stores,
  onToggleSelect,
  onToggleExpand,
  onApplied,
}: {
  index: number;
  user: SettingsUser;
  meta: { label: string; className: string };
  open: boolean;
  selected: boolean;
  stores: { id: string; name: string }[];
  onToggleSelect: () => void;
  onToggleExpand: () => void;
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [roleDraft, setRoleDraft] = useState(user.role);
  const [storeDraft, setStoreDraft] = useState(user.assigned_store_ids[0] || '');
  const [confirmRole, setConfirmRole] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  const saveRole = useMutation({
    mutationFn: async () => {
      const res = await updateUser(user.id, { role: roleDraft, confirmed: true });
      if (res.error || !res.data) throw new Error(res.error || 'Role update failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Role updated');
      setConfirmRole(false);
    },
  });

  const saveStores = useMutation({
    mutationFn: async () => {
      const res = await updateUser(user.id, {
        store_ids: storeDraft ? [storeDraft] : [],
        confirmed: false,
      });
      if (res.error || !res.data) throw new Error(res.error || 'Store update failed');
      return res.data;
    },
    onSuccess: (payload) => onApplied(payload, 'Store assignment saved'),
  });

  const deactivate = useMutation({
    mutationFn: async () => {
      const res = await deactivateUser(user.id, true);
      if (res.error || !res.data) throw new Error(res.error || 'Deactivate failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Access removed');
      setConfirmDeactivate(false);
    },
  });

  const resend = useMutation({
    mutationFn: async () => {
      const res = await resendInvite(user.id);
      if (res.error || !res.data) throw new Error(res.error || 'Resend failed');
      return res.data;
    },
    onSuccess: (payload) => onApplied(payload, 'Invite resent'),
  });

  return (
    <>
      <AnimatedTableRow
        index={index}
        className={cn(open && 'bg-[color:var(--s2)]/80')}
      >
        <td className="px-4 py-3.5">
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelect}
            aria-label={`Select ${user.name}`}
          />
        </td>
        <td className={TD}>
          <button
            type="button"
            onClick={onToggleExpand}
            className="text-left font-semibold text-[color:var(--t1)] hover:underline"
          >
            {user.name}
          </button>
        </td>
        <td className={cn(TD, 'text-[color:var(--t2)]')}>{user.email}</td>
        <td className={TD}>{ROLE_LABEL[user.role] || user.role}</td>
        <td className={cn(TD, 'text-[color:var(--t2)]')}>
          {user.role === 'owner'
            ? 'Portfolio-wide'
            : user.assigned_store_names.join(', ') || (
                <span className="text-[color:var(--a)]">Unassigned</span>
              )}
        </td>
        <td className={TD}>
          <StatusPill label={meta.label} className={meta.className} />
        </td>
        <td className={cn(TD, 'text-[color:var(--t2)]')}>
          {formatRelativeLogin(user.last_login_at)}
        </td>
      </AnimatedTableRow>
      {open ? (
        <tr className="border-b border-[color:var(--line2)] bg-[color:var(--s2)]/40">
          <td colSpan={7} className="px-4 py-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-3">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Profile
                </p>
                <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 text-[13px]">
                  <dt className="text-[color:var(--t3)]">Name</dt>
                  <dd>{user.name}</dd>
                  <dt className="text-[color:var(--t3)]">Email</dt>
                  <dd>{user.email}</dd>
                  <dt className="text-[color:var(--t3)]">Phone</dt>
                  <dd>{user.phone || '—'}</dd>
                </dl>

                {user.missing_store_assignment ? (
                  <p className="flex items-start gap-2 rounded-[6px] border border-[color:var(--a)]/40 bg-[color:var(--a)]/10 px-3 py-2 text-[12px] text-[color:var(--a)]">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    No store assignment — this is likely a configuration error for admins and
                    salesreps.
                  </p>
                ) : null}

                {user.status === 'invited' ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center gap-1.5')}
                      disabled={resend.isPending}
                      onClick={() => resend.mutate()}
                    >
                      <Mail className="size-3.5" aria-hidden />
                      Resend invite
                    </button>
                    <button
                      type="button"
                      className="rounded-xl border border-[color:var(--r)]/40 px-3 py-2 text-[12px] font-semibold text-[color:var(--r)]"
                      onClick={() => setConfirmDeactivate(true)}
                    >
                      Revoke invite
                    </button>
                  </div>
                ) : null}

                {user.status !== 'invited' && user.status !== 'suspended' ? (
                  <>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                        Role
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <OwnerSelect
                          value={roleDraft}
                          onValueChange={setRoleDraft}
                          options={[
                            { value: 'owner', label: 'Owner' },
                            { value: 'admin', label: 'Admin' },
                            { value: 'salesrep', label: 'Salesrep' },
                          ]}
                          className="w-auto min-w-[10rem]"
                          disabled={user.role === 'owner'}
                          searchPlaceholder={false}
                        />
                        <button
                          type="button"
                          disabled={roleDraft === user.role || user.role === 'owner'}
                          className={SETTINGS_PRIMARY_BUTTON}
                          onClick={() => setConfirmRole(true)}
                        >
                          Save role
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
                        Store assignment
                      </label>
                      {user.role === 'owner' || roleDraft === 'owner' ? (
                        <p className="text-[13px] text-[color:var(--t2)]">
                          Owners have portfolio-wide access by definition — no store assignment
                          needed.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <OwnerSelect
                            value={storeDraft}
                            onValueChange={setStoreDraft}
                            options={[
                              { value: '', label: 'Select store…' },
                              ...stores.map((st) => ({ value: st.id, label: st.name })),
                            ]}
                            className="w-auto min-w-[12rem]"
                          />
                          <button
                            type="button"
                            className={SETTINGS_PRIMARY_BUTTON}
                            disabled={saveStores.isPending}
                            onClick={() => saveStores.mutate()}
                          >
                            Save stores
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                ) : null}
              </div>

              <div className="space-y-3">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Permissions
                </p>
                <div className={PANEL}>
                  <p className="text-[13px] text-[color:var(--t1)]">
                    As {ROLE_LABEL[user.role] === 'Admin' ? 'an Admin' : `a ${ROLE_LABEL[user.role] || user.role}`}, this person can:{' '}
                    {user.permission_summary.can.join('; ')}.
                  </p>
                  <p className="mt-2 text-[13px] text-[color:var(--t2)]">
                    They cannot: {user.permission_summary.cannot.join('; ')}.
                  </p>
                </div>

                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Activity
                </p>
                <ul className="space-y-1.5 text-[13px]">
                  <li className="text-[color:var(--t2)]">
                    Last login: {formatRelativeLogin(user.last_login_at)}
                    {user.last_login_at ? ` (${formatExactDate(user.last_login_at)})` : ''}
                  </li>
                  {user.activity_log.slice(0, 5).map((a, i) => (
                    <li key={`${a.timestamp}-${i}`} className="text-[color:var(--t2)]">
                      <span className="font-medium text-[color:var(--t1)]">{a.action}</span>
                      {a.detail ? ` — ${a.detail}` : ''}
                      <span className="text-[color:var(--t3)]">
                        {' '}
                        · {formatExactDate(a.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>

                {user.status !== 'suspended' && user.status !== 'invited' ? (
                  <div className={DANGER_ZONE}>
                    <p className="text-[13px] font-semibold text-[color:var(--r)]">
                      Deactivate / Remove access
                    </p>
                    <p className="mt-1 text-[12px] text-[color:var(--t2)]">
                      Immediately removes this person&apos;s access to SalesNest. Historical
                      coaching and training data is retained.
                    </p>
                    <button
                      type="button"
                      className="mt-3 rounded-xl bg-[color:var(--r)] px-3 py-2 text-[12px] font-semibold text-white"
                      onClick={() => setConfirmDeactivate(true)}
                    >
                      Remove access
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </td>
        </tr>
      ) : null}

      <ConfirmModal
        open={confirmRole}
        onOpenChange={setConfirmRole}
        title="Change role?"
        description={`This will change ${user.name}'s role to ${ROLE_LABEL[roleDraft] || roleDraft}. Role changes affect data access and should not be made silently.`}
        confirmLabel="Confirm role change"
        onConfirm={() => saveRole.mutate()}
      />
      <ConfirmModal
        open={confirmDeactivate}
        onOpenChange={setConfirmDeactivate}
        title={user.status === 'invited' ? 'Revoke invite?' : 'Remove access?'}
        description={
          user.status === 'invited'
            ? `This will revoke the pending invitation for ${user.name}.`
            : `This will immediately remove ${user.name}'s access to SalesNest. Their historical coaching and training data will be retained.`
        }
        confirmLabel={user.status === 'invited' ? 'Revoke invite' : 'Remove access'}
        confirmVariant="destructive"
        onConfirm={() => deactivate.mutate()}
      />
    </>
  );
}

function InviteUserDialog({
  open,
  onOpenChange,
  stores,
  onApplied,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stores: { id: string; name: string }[];
  onApplied: (payload: SettingsAdminPayload, message: string) => void;
}) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('admin');
  const [storeId, setStoreId] = useState(stores[0]?.id || '');

  const invite = useMutation({
    mutationFn: async () => {
      const res = await inviteUser({
        email: email.trim().toLowerCase(),
        role,
        store_ids: role === 'owner' ? [] : storeId ? [storeId] : [],
      });
      if (res.error || !res.data) throw new Error(res.error || 'Invite failed');
      return res.data;
    },
    onSuccess: (payload) => {
      onApplied(payload, 'Invitation sent');
      setEmail('');
      onOpenChange(false);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]">
        <DialogHeader>
          <DialogTitle>Invite User</DialogTitle>
          <DialogDescription className="text-[color:var(--t3)]">
            Send an email invite with a role and optional store assignment.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) invite.mutate();
          }}
        >
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Email
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={SETTINGS_INPUT_CLASS}
              placeholder="name@company.com"
            />
          </div>
          {invite.error ? (
            <div className="space-y-1">
              <p className="text-[12px] text-[color:var(--r)]">
                {invite.error instanceof Error ? invite.error.message : 'Invite failed'}
              </p>
              {invite.error instanceof Error && isSeatLimitMessage(invite.error.message) ? (
                <CostAnalysisLink />
              ) : null}
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Role
            </label>
            <OwnerSelect
              value={role}
              onValueChange={setRole}
              options={ROLE_INVITE_OPTIONS.map((o) => ({
                value: o.value,
                label: o.label,
              }))}
              className="w-full"
              searchPlaceholder={false}
            />
            {role === 'admin' ? (
              <p className="mt-1.5 text-[11px] text-[color:var(--t3)]">
                Manager and Admin are the same role in SalesNest — invites labeled Manager
                normalize to Admin.
              </p>
            ) : null}
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-[color:var(--t2)]">
              Store assignment
            </label>
            <OwnerSelect
              value={storeId}
              onValueChange={setStoreId}
              options={stores.map((st) => ({ value: st.id, label: st.name }))}
              className="w-full"
            />
          </div>
          {invite.isError && !invite.error ? (
            <p className="text-[12px] text-[color:var(--r)]">Invite failed</p>
          ) : null}
          <DialogFooter>
            <button
              type="button"
              className="rounded-xl border border-[color:var(--line2)] px-4 py-2 text-[13px]"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={invite.isPending || !email.trim()}
              className={SETTINGS_PRIMARY_BUTTON}
            >
              Send invite
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
