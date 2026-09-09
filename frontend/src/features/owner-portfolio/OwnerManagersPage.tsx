'use client';

/**
 * Owner — Team & Managers
 *
 * Owners can:
 *  - See all managers (admins) across every dealership in their group
 *  - Invite a manager to a specific dealership (role = admin)
 *  - Remove / flag a manager
 *
 * Admins can also invite managers from /team/invite (standard flow).
 */

import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  Check,
  Loader2,
  Mail,
  MoreHorizontal,
  Plus,
  Search,
  Shield,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { listDealerships, selectDealership } from '@/features/owner-portfolio/api';
import { DealershipSwitcher } from '@/features/owner-portfolio/branch';
import { writeActiveUnitId } from '@/lib/auth/roles';
import { sendInvitations } from '@/features/invitations/api';
import { api } from '@/lib/api/authFetch';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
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
  A_META,
  ToneChip,
} from '@/components/analytics/analyticsUi';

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
            The person will receive an email with a set-up link. They'll be assigned the <strong>Admin</strong> role for the selected store.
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
            <select
              required
              value={dealershipId}
              onChange={(e) => setDealershipId(e.target.value)}
              className={cn(SETTINGS_INPUT_CLASS, 'cursor-pointer')}
            >
              {dealerships.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}{d.brand ? ` (${d.brand})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-1 flex items-center gap-2 rounded-[8px] bg-[color:var(--bt)]/30 px-3 py-2">
            <Shield className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <p className="text-[12px] text-[color:var(--t2)]">
              This person gets <strong>Admin</strong> access to the selected store only. Owners retain cross-store visibility.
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
                <><Loader2 className="size-3.5 animate-spin" aria-hidden /> Sending…</>
              ) : (
                <><Mail className="size-3.5" aria-hidden /> Send invite</>
              )}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Manager card ──────────────────────────────────────────── */

function ManagerCard({ manager }: { manager: ManagerRow }) {
  const initials = (manager.full_name ?? manager.email)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || '?';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.2 }}
      className={cn(
        ENTERPRISE_SURFACE_PANEL,
        'flex items-center gap-4 px-4 py-3.5',
      )}
    >
      {/* Avatar */}
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--blue)]/15 text-[12px] font-bold text-[color:var(--blue)]">
        {initials}
      </span>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold text-[color:var(--t1)]">
          {manager.full_name ?? '—'}
        </p>
        <p className="truncate text-[12px] text-[color:var(--t3)]">{manager.email}</p>
      </div>

      {/* Store badge */}
      {manager.dealership_name && (
        <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[color:var(--line2)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)] sm:flex">
          <Building2 className="size-3 shrink-0" aria-hidden />
          {manager.dealership_name}
        </span>
      )}

      {/* Role chip */}
      <ToneChip tone="info">
        {manager.role === 'admin' ? 'Store Admin' : manager.role}
      </ToneChip>
    </motion.div>
  );
}

/* ─── Main page ─────────────────────────────────────────────── */

export function OwnerManagersPage() {
  const [q, setQ] = useState('');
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
      // Enrich with dealership name
      const dealerships = dealershipQuery.data ?? [];
      return (res.data ?? []).map((m) => ({
        ...m,
        dealership_name:
          dealerships.find((d) => d.id === m.organization_id)?.name ?? undefined,
      }));
    },
    enabled: !!dealershipQuery.data,
  });

  const filtered = (managersQuery.data ?? []).filter((m) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return true;
    return [m.full_name, m.email, m.dealership_name]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });

  const dealerships = (dealershipQuery.data ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    brand: d.brand,
  }));

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, 'max-w-3xl')}>
      {/* Header */}
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Owner · Operations
          </p>
          <h1 className="mt-1 text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--t1)]">
            Team & Managers
          </h1>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">
            All store admins across your portfolio. Invite new managers and assign them to a dealership.
          </p>
        </div>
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
      </header>

      {/* Role explainer */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex items-start gap-3 p-4')}>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--bt)] text-[color:var(--blue)]">
            <Shield className="size-4" aria-hidden />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">Owner (you)</p>
            <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
              Global access across all dealerships. Can manage managers and set group strategy.
            </p>
          </div>
        </div>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex items-start gap-3 p-4')}>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--s4)] text-[color:var(--t2)]">
            <UserCog className="size-4" aria-hidden />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">Store Admin (manager)</p>
            <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
              Scoped to their assigned dealership. Can invite reps, manage training, and review coaching.
            </p>
          </div>
        </div>
      </div>

      {/* Search */}
      <label className="flex items-center gap-2.5 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3.5 py-3 transition-colors focus-within:border-[color:var(--blue)]/60 focus-within:ring-1 focus-within:ring-[color:var(--blue)]/20">
        <Search className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, email, or store…"
          className="w-full bg-transparent text-[13px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
        />
        <AnimatePresence>
          {q && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.15 }}
              onClick={() => setQ('')}
              className="text-[color:var(--t3)] hover:text-[color:var(--t1)]"
            >
              <X className="size-4" aria-hidden />
            </motion.button>
          )}
        </AnimatePresence>
      </label>

      {/* Manager list */}
      <div className="flex flex-col gap-2">
        {managersQuery.isLoading || dealershipQuery.isLoading ? (
          <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex items-center gap-3 px-5 py-5')}>
            <Loader2 className="size-4 animate-spin text-[color:var(--t3)]" aria-hidden />
            <span className="text-[13px] text-[color:var(--t3)]">Loading managers…</span>
          </div>
        ) : managersQuery.isError ? (
          <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-5 py-5')}>
            <p className="text-[13px] text-[color:var(--t3)]">
              Could not load managers. The API endpoint may not be set up yet —{' '}
              <button
                type="button"
                onClick={() => qc.invalidateQueries({ queryKey: ['owner-managers'] })}
                className="font-medium text-[color:var(--blue)] hover:underline"
              >
                retry
              </button>
              .
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col items-center gap-3 px-5 py-12 text-center')}>
            <UserPlus className="size-8 text-[color:var(--t3)]" aria-hidden />
            <p className="text-[13px] font-medium text-[color:var(--t2)]">
              {q ? 'No managers match that search.' : 'No managers yet.'}
            </p>
            {!q && (
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                disabled={dealerships.length === 0}
                className={cn(SETTINGS_PRIMARY_BUTTON, 'flex items-center gap-2')}
              >
                <Plus className="size-4" aria-hidden />
                Invite your first manager
              </button>
            )}
          </div>
        ) : (
          <AnimatePresence>
            {filtered.map((m) => (
              <ManagerCard key={m.id} manager={m} />
            ))}
          </AnimatePresence>
        )}
      </div>

      {/* Invite dialog */}
      <InviteManagerDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        dealerships={dealerships}
      />
    </div>
  );
}
