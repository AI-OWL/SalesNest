'use client';

/**
 * Owner — Team & Managers
 *
 * Owners can:
 *  - See all managers (admins) across every dealership in their group
 *  - Invite a manager to a specific dealership (role = admin)
 *
 * Admins can also invite managers from /team/invite (standard flow).
 */

import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Loader2,
  Mail,
  Search,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { listDealerships, selectDealership } from '@/features/owner-portfolio/api';
import { DealershipSwitcher } from '@/features/owner-portfolio/branch';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import {
  OWNER_TABLE_SHELL_CLASS,
  PeopleKpiRow,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { writeActiveUnitId } from '@/lib/auth/roles';
import { sendInvitations } from '@/features/invitations/api';
import { api } from '@/lib/api/authFetch';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  SETTINGS_INPUT_CLASS,
  SETTINGS_PRIMARY_BUTTON,
} from '@/components/settings/settingsFormTokens';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AnimatedTableRow,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';

/* ─── Types ─────────────────────────────────────────────────── */

type ManagerRow = {
  id: string;
  full_name: string | null;
  email: string;
  role: string;
  organization_id: string;
  dealership_name?: string;
};

/* ─── Invite dialog ─────────────────────────────────────────── */

interface InviteManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dealerships: { id: string; name: string; brand: string | null }[];
}

function InviteManagerDialog({ open, onOpenChange, dealerships }: InviteManagerDialogProps) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [dealershipId, setDealershipId] = useState(dealerships[0]?.id ?? '');

  useEffect(() => {
    if (!dealershipId && dealerships[0]?.id) setDealershipId(dealerships[0].id);
  }, [dealerships, dealershipId]);

  const invite = useMutation({
    mutationFn: async () => {
      const selectRes = await selectDealership(dealershipId);
      if (selectRes.error) throw new Error(selectRes.error);
      writeActiveUnitId(dealershipId);
      const res = await sendInvitations([email.trim().toLowerCase()], 'admin', dealershipId);
      if (res.error) throw new Error(res.error);
      if (res.data?.failed?.length) {
        throw new Error(res.data.failed.map((f) => `${f.email}: ${f.error}`).join(' · '));
      }
      if (!res.data?.sent?.length) {
        throw new Error(
          res.data?.requires_payment
            ? 'Seat limit reached for this store.'
            : 'Invite was not sent.',
        );
      }
      return res.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-managers'] });
      setEmail('');
      setName('');
      onOpenChange(false);
    },
  });

  function handleClose() {
    if (!invite.isPending) {
      setEmail('');
      setName('');
      onOpenChange(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]">
        <DialogHeader>
          <DialogTitle className="text-[16px] font-bold tracking-[-0.02em]">
            Invite a manager
          </DialogTitle>
          <DialogDescription className="text-[13px] text-[color:var(--t3)]">
            They receive a set-up email and get the <strong>Admin</strong> role for the selected
            store.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim() && dealershipId) invite.mutate();
          }}
          className="flex flex-col gap-3 pt-1"
        >
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Email address *
            </label>
            <input
              required
              type="email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="manager@dealership.com"
              className={SETTINGS_INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Full name (optional)
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Jane Smith"
              className={SETTINGS_INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Assign to dealership *
            </label>
            <OwnerSelect
              value={dealershipId}
              onValueChange={setDealershipId}
              options={dealerships.map((d) => ({
                value: d.id,
                label: d.brand ? `${d.name} (${d.brand})` : d.name,
              }))}
              className="w-full"
            />
          </div>

          <div className="mt-1 flex items-center gap-2 rounded-[8px] bg-[color:var(--bt)]/30 px-3 py-2">
            <Shield className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <p className="text-[12px] text-[color:var(--t2)]">
              Admin access is scoped to that store. You keep cross-store visibility as Owner.
            </p>
          </div>

          {invite.isError && (
            <p className="rounded-[8px] bg-red-500/10 px-3 py-2 text-[12px] text-red-400">
              {invite.error instanceof Error ? invite.error.message : 'Something went wrong'}
            </p>
          )}

          <DialogFooter className="mt-1 border-t-0 bg-transparent p-0">
            <button
              type="button"
              onClick={handleClose}
              disabled={invite.isPending}
              className="rounded-xl border border-[color:var(--line2)] px-4 py-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={invite.isPending || !email.trim() || !dealershipId}
              className={cn(SETTINGS_PRIMARY_BUTTON, 'flex items-center gap-2')}
            >
              {invite.isPending ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden /> Sending…
                </>
              ) : (
                <>
                  <Mail className="size-3.5" aria-hidden /> Send invite
                </>
              )}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function initialsFor(manager: ManagerRow) {
  return (
    (manager.full_name ?? manager.email)
      .split(/[\s@]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

function roleLabel(role: string) {
  if (role === 'admin') return 'Store Admin';
  if (role === 'owner') return 'Owner';
  return role;
}

/* ─── Main page ─────────────────────────────────────────────── */

export function OwnerManagersPage() {
  const [q, setQ] = useState('');
  const [storeFilter, setStoreFilter] = useState('all');
  const [inviteOpen, setInviteOpen] = useState(false);
  const qc = useQueryClient();

  const dealershipQuery = useQuery({
    queryKey: ['owner-dealerships'],
    queryFn: async () => {
      const res = await listDealerships();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load locations');
      return res.data;
    },
  });

  const managersQuery = useQuery({
    queryKey: ['owner-managers'],
    queryFn: async () => {
      const res = await api.get<ManagerRow[]>('/api/owner/managers');
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load managers');
      const dealerships = dealershipQuery.data ?? [];
      return (res.data ?? []).map((m) => ({
        ...m,
        dealership_name:
          dealerships.find((d) => d.id === m.organization_id)?.name ?? undefined,
      }));
    },
    enabled: !!dealershipQuery.data,
  });

  const managers = useMemo(() => managersQuery.data ?? [], [managersQuery.data]);
  const dealerships = useMemo(
    () =>
      (dealershipQuery.data ?? []).map((d) => ({
        id: d.id,
        name: d.name,
        brand: d.brand,
      })),
    [dealershipQuery.data],
  );

  const coveredStoreIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of managers) {
      if (m.organization_id) ids.add(m.organization_id);
    }
    return ids;
  }, [managers]);

  const storesCovered = coveredStoreIds.size;
  const storesNeedingManager = Math.max(0, dealerships.length - storesCovered);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return managers.filter((m) => {
      if (storeFilter !== 'all' && m.organization_id !== storeFilter) return false;
      if (!needle) return true;
      return [m.full_name, m.email, m.dealership_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [managers, q, storeFilter]);

  const loading = managersQuery.isLoading || dealershipQuery.isLoading;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Operations"
        title="Team & Managers"
        subtitle="Invite store admins and assign them to a dealership."
        meta={
          !loading && managersQuery.isSuccess ? (
            <>
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                {managers.length}
              </span>{' '}
              manager{managers.length !== 1 ? 's' : ''}
              {dealerships.length > 0 ? (
                <>
                  {' '}
                  ·{' '}
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {storesCovered}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {dealerships.length}
                  </span>{' '}
                  stores covered
                </>
              ) : null}
              {filtered.length !== managers.length ? (
                <>
                  {' '}
                  · showing{' '}
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {filtered.length}
                  </span>
                </>
              ) : null}
            </>
          ) : null
        }
        action={
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <DealershipSwitcher
              placement="header"
              showPortfolioAll={false}
              className="w-[min(100%,14.5rem)] min-w-[11rem]"
            />
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              disabled={dealerships.length === 0}
              className={cn(SETTINGS_PRIMARY_BUTTON, 'flex shrink-0 items-center gap-2')}
            >
              <UserPlus className="size-4" aria-hidden />
              Invite manager
            </button>
          </div>
        }
      />

      <div className="mt-5 space-y-5">
        <PeopleKpiRow
          metrics={[
            {
              title: 'Managers',
              value: loading ? '—' : String(managers.length),
              caption: 'Store admins in your group',
              icon: Users,
              iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
            },
            {
              title: 'Stores covered',
              value: loading ? '—' : String(storesCovered),
              caption:
                dealerships.length > 0
                  ? `of ${dealerships.length} dealerships`
                  : 'No dealerships yet',
              icon: Building2,
              iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
            },
            {
              title: 'Need a manager',
              value: loading ? '—' : String(storesNeedingManager),
              caption:
                storesNeedingManager > 0
                  ? 'Invite an admin for each open store'
                  : 'Every store has coverage',
              icon: Shield,
              iconShell:
                storesNeedingManager > 0
                  ? WORKSPACE_KPI_ICON_SHELL.amber
                  : WORKSPACE_KPI_ICON_SHELL.emerald,
            },
          ]}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]"
              aria-hidden
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name, email, or store…"
              className="h-11 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] pl-10 pr-10 text-[13px] text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)]/50"
            />
            {q ? (
              <button
                type="button"
                onClick={() => setQ('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--t3)] hover:text-[color:var(--t1)]"
                aria-label="Clear search"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : null}
          </label>
          <OwnerSelect
            value={storeFilter}
            onValueChange={setStoreFilter}
            options={[
              { value: 'all', label: 'All stores' },
              ...dealerships.map((d) => ({
                value: d.id,
                label: d.brand ? `${d.name} (${d.brand})` : d.name,
              })),
            ]}
            className="w-full sm:w-[min(100%,16rem)]"
            ariaLabel="Filter by store"
          />
        </div>

        {loading ? (
          <div className={cn(OWNER_TABLE_SHELL_CLASS, 'flex items-center gap-3 px-5 py-8')}>
            <Loader2 className="size-4 animate-spin text-[color:var(--t3)]" aria-hidden />
            <span className="text-[13px] text-[color:var(--t3)]">Loading managers…</span>
          </div>
        ) : managersQuery.isError ? (
          <div className={cn(OWNER_TABLE_SHELL_CLASS, 'px-5 py-8')}>
            <p className="text-[13px] text-[color:var(--t3)]">
              Could not load managers.{' '}
              <button
                type="button"
                onClick={() => qc.invalidateQueries({ queryKey: ['owner-managers'] })}
                className="font-medium text-[color:var(--blue)] hover:underline"
              >
                Retry
              </button>
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <PeopleEmptyState
            icon={UserPlus}
            title={q || storeFilter !== 'all' ? 'No managers match' : 'No managers yet'}
            detail={
              q || storeFilter !== 'all'
                ? 'Try a different search or store filter.'
                : 'Invite a store admin and assign them to a dealership to get started.'
            }
            action={
              !q && storeFilter === 'all' ? (
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  disabled={dealerships.length === 0}
                  className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex items-center gap-2')}
                >
                  <UserPlus className="size-4" aria-hidden />
                  Invite your first manager
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className={OWNER_TABLE_SHELL_CLASS}>
            <div className="overflow-x-auto">
              <Table className="min-w-[720px] text-left" containerClassName="overflow-visible">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-12 min-w-[220px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Manager
                    </TableHead>
                    <TableHead className="h-12 min-w-[200px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Email
                    </TableHead>
                    <TableHead className="h-12 min-w-[160px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Store
                    </TableHead>
                    <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Role
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody key={`${storeFilter}:${q}:${filtered.length}`}>
                  {filtered.map((m, i) => (
                    <AnimatedTableRow key={m.id} index={i}>
                      <TableCell className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-[color:var(--bt)] text-[11px] font-bold text-[color:var(--blue)]">
                            {initialsFor(m)}
                          </span>
                          <p className="truncate text-[15px] font-semibold text-[color:var(--t1)]">
                            {m.full_name?.trim() || '—'}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-[14px] text-[color:var(--t1)]/80">
                        {m.email}
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <span className="inline-flex max-w-[220px] items-center gap-1.5 truncate text-[14px] text-[color:var(--t1)]">
                          <Building2
                            className="size-3.5 shrink-0 text-[color:var(--t3)]"
                            aria-hidden
                          />
                          <span className="truncate">{m.dealership_name ?? '—'}</span>
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <span className="inline-flex whitespace-nowrap rounded-[6px] bg-[color:var(--bt)] px-2.5 py-1 text-[13px] font-semibold text-[color:var(--blue)]">
                          {roleLabel(m.role)}
                        </span>
                      </TableCell>
                    </AnimatedTableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="border-t border-[color:var(--line2)] px-4 py-3.5 text-[14px] text-muted-foreground sm:px-5">
              Showing{' '}
              <span className="font-medium tabular-nums text-foreground">{filtered.length}</span> of{' '}
              <span className="font-medium tabular-nums text-foreground">{managers.length}</span>
            </p>
          </div>
        )}
      </div>

      <InviteManagerDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        dealerships={dealerships}
      />
    </div>
  );
}
