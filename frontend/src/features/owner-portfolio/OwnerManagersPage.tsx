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

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Building2,
  Clock3,
  Loader2,
  Mail,
  Search,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { listDealerships, selectDealership, createDealership } from '@/features/owner-portfolio/api';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { ownerKpiCount } from '@/features/owner-portfolio/ownerKpiDisplay';
import {
  OwnerKpiBreakdownDrawer,
  useOwnerKpiDrawer,
} from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import { RankingsTabContent } from '@/features/leaderboard/RankingsTabContent';
import {
  OWNER_TABLE_SHELL_CLASS,
  PeopleKpiRow,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { writeActiveUnitId } from '@/lib/auth/roles';
import { sendInvitations } from '@/features/invitations/api';
import { SettingsToast, useSettingsToast } from '@/features/owner-portfolio/settings-admin/shared';
import { api } from '@/lib/api/authFetch';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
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
  courses_created?: number;
  courses_published?: number;
  courses_this_week?: number;
  enrollments_this_week?: number;
  pending_reviews?: number;
  oldest_pending_hours?: number | null;
  last_course_at?: string | null;
  focus?: string;
};

type OwnerInvitationRow = {
  id: string;
  email: string;
  role: string;
  status: string;
  organization_id: string;
  dealership_name: string;
  inviter_name: string | null;
  created_at: string;
  expires_at: string;
  accepted_at: string | null;
};

type OwnerInvitationsPayload = {
  invitations: OwnerInvitationRow[];
  pending_count: number;
  accepted_count: number;
};

/* ─── Invite dialog ─────────────────────────────────────────── */

interface InviteManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dealerships: { id: string; name: string; brand: string | null }[];
  hireRole: 'admin' | 'salesrep';
  initialDealershipId?: string | null;
  onSent: (info: {
    email: string;
    storeName: string;
    role: 'admin' | 'salesrep';
    emailDelivered: boolean;
  }) => void;
}

function InviteManagerDialog({
  open,
  onOpenChange,
  dealerships,
  hireRole,
  initialDealershipId,
  onSent,
}: InviteManagerDialogProps) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [dealershipId, setDealershipId] = useState(dealerships[0]?.id ?? '');
  const [newRooftopName, setNewRooftopName] = useState('');
  const hiringManager = hireRole === 'admin';
  const selectedStore = dealerships.find((d) => d.id === dealershipId) ?? dealerships[0];
  const noRooftops = dealerships.length === 0;

  useEffect(() => {
    if (open) qc.invalidateQueries({ queryKey: ['owner-dealerships'] });
  }, [open, qc]);

  useEffect(() => {
    if (!open) return;
    if (
      initialDealershipId &&
      dealerships.some((d) => d.id === initialDealershipId)
    ) {
      setDealershipId(initialDealershipId);
      return;
    }
    if (!dealerships.some((d) => d.id === dealershipId) && dealerships[0]?.id) {
      setDealershipId(dealerships[0].id);
    }
  }, [open, dealerships, dealershipId, initialDealershipId]);

  const invite = useMutation({
    mutationFn: async () => {
      let targetId = dealershipId;
      if (noRooftops) {
        const rooftopName = newRooftopName.trim();
        if (!rooftopName) throw new Error('Enter a rooftop name.');
        const created = await createDealership({
          name: rooftopName,
          location_name: rooftopName,
        });
        if (created.error || !created.data) {
          throw new Error(created.error ?? 'Could not create rooftop.');
        }
        targetId = created.data.id;
        setDealershipId(targetId);
      }
      if (!targetId) throw new Error('Choose a rooftop.');
      const selectRes = await selectDealership(targetId);
      if (selectRes.error) throw new Error(selectRes.error);
      writeActiveUnitId(targetId);
      const res = await sendInvitations([email.trim().toLowerCase()], hireRole, targetId);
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
      return { invite: res.data, storeName: noRooftops ? newRooftopName.trim() : selectedStore?.name };
    },
    onSuccess: (data) => {
      const sentEmail = email.trim().toLowerCase();
      qc.invalidateQueries({ queryKey: ['owner-managers'] });
      qc.invalidateQueries({ queryKey: ['owner-invitations'] });
      qc.invalidateQueries({ queryKey: ['owner-dealerships'] });
      onSent({
        email: sentEmail,
        storeName: data.storeName ?? 'the store',
        role: hireRole,
        emailDelivered: data.invite.email_provider_configured !== false,
      });
      setEmail('');
      setName('');
      setNewRooftopName('');
      onOpenChange(false);
    },
  });

  function handleClose() {
    if (invite.isPending) return;
    setEmail('');
    setName('');
    setNewRooftopName('');
    invite.reset();
    onOpenChange(false);
  }

  const fieldLabel =
    'text-sn-sm font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]';
  const fieldInput = cn(SETTINGS_INPUT_CLASS, '!h-12 !text-sn-md');

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
    >
      <DialogContent
        className={cn(
          'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]',
          'w-[calc(100%-1.5rem)] !max-w-lg gap-0 overflow-visible p-0 sm:rounded-[16px]',
        )}
      >
        <DialogHeader className="space-y-0 border-b border-[color:var(--line2)] px-6 py-5 text-left sm:px-7 sm:py-6">
          <div className="flex items-start gap-3.5 pr-8">
            <span
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-[12px] ring-1 ring-inset',
                hiringManager ? WORKSPACE_KPI_ICON_SHELL.violet : WORKSPACE_KPI_ICON_SHELL.emerald,
              )}
            >
              {hiringManager ? (
                <UserPlus className="size-5" aria-hidden />
              ) : (
                <Users className="size-5" aria-hidden />
              )}
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-sn-lg font-semibold tracking-[-0.03em] text-[color:var(--t1)] sm:text-sn-xl">
                {hiringManager ? 'Invite a manager' : 'Hire a sales rep'}
              </DialogTitle>
              <DialogDescription className="mt-1.5 text-sn-base leading-relaxed text-[color:var(--t2)]">
                {hiringManager
                  ? 'They get a setup email and Admin access for one rooftop. You keep owner visibility across the group.'
                  : 'They get a setup email and join that rooftop as a sales rep. They show on the leaderboard after they practice.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim() && (dealershipId || newRooftopName.trim())) invite.mutate();
          }}
          className="flex flex-col gap-5 px-6 py-5 sm:px-7 sm:py-6"
        >
          <div
            className={cn(
              'flex items-start gap-3 rounded-[12px] border px-4 py-3.5',
              'border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:var(--bt)]',
            )}
          >
            <Shield className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <div className="min-w-0">
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
                {hiringManager ? 'Store Admin' : 'Sales rep'}
                {selectedStore ? ` · ${selectedStore.name}` : ''}
              </p>
              <p className="mt-0.5 text-sn-sm leading-snug text-[color:var(--t2)]">
                {hiringManager
                  ? 'They can run Hatch for this store only: DNA, modules, and coaching reviews.'
                  : 'They train on this store DNA and modules. They cannot invite other admins.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="invite-manager-email" className={fieldLabel}>
              Email address *
            </label>
            <input
              id="invite-manager-email"
              required
              type="email"
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={hiringManager ? 'manager@dealership.com' : 'rep@dealership.com'}
              className={fieldInput}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="invite-manager-name" className={fieldLabel}>
              Full name
              <span className="ml-1.5 font-medium normal-case tracking-normal text-[color:var(--t3)]">
                Optional
              </span>
            </label>
            <input
              id="invite-manager-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Smith"
              className={fieldInput}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label
              className={fieldLabel}
              htmlFor={noRooftops ? 'invite-manager-rooftop-name' : undefined}
            >
              Assign to rooftop *
            </label>
            {noRooftops ? (
              <>
                <input
                  id="invite-manager-rooftop-name"
                  required
                  value={newRooftopName}
                  onChange={(e) => setNewRooftopName(e.target.value)}
                  placeholder="e.g. Downtown Kia"
                  className={fieldInput}
                />
                <p className="text-sn-sm text-[color:var(--t3)]">
                  No rooftops on this group yet. Enter a store name and we will create it, then send
                  the invite there.
                </p>
              </>
            ) : (
              <OwnerSelect
                value={dealershipId}
                onValueChange={setDealershipId}
                ariaLabel="Assign to rooftop"
                leading={<Building2 className="size-4" aria-hidden />}
                searchPlaceholder="Search rooftops"
                disablePortal
                options={dealerships.map((d) => ({
                  value: d.id,
                  label: d.brand ? `${d.name} · ${d.brand}` : d.name,
                }))}
                className="w-full [&_button]:h-12 [&_button]:text-sn-base"
              />
            )}
          </div>

          {invite.isError ? (
            <p className="rounded-[10px] bg-[color:var(--r)]/10 px-4 py-3 text-sn-base text-[color:var(--r)]">
              {invite.error instanceof Error ? invite.error.message : 'Something went wrong'}
            </p>
          ) : null}

          <DialogFooter className="mt-1 flex flex-col-reverse gap-3 border-t-0 bg-transparent p-0 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleClose}
              disabled={invite.isPending}
              className="h-12 rounded-xl border border-[color:var(--line2)] px-5 text-sn-base font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                invite.isPending ||
                !email.trim() ||
                (noRooftops ? !newRooftopName.trim() : !dealershipId)
              }
              className={cn(SETTINGS_PRIMARY_BUTTON, 'flex h-12 items-center justify-center gap-2 px-5 text-sn-base')}
            >
              {invite.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Mail className="size-4" aria-hidden />
              )}
              {invite.isPending ? 'Sending…' : 'Send invite'}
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
  if (role === 'admin' || role === 'manager') return 'Store Admin';
  if (role === 'owner') return 'Owner';
  if (role === 'salesrep' || role === 'rep') return 'Sales rep';
  return role;
}

function inviteStatusMeta(status: string) {
  if (status === 'pending') {
    return {
      label: 'Pending',
      className: 'border-[color:var(--blue)]/30 bg-[color:var(--blue)]/10 text-[color:var(--blue)]',
    };
  }
  if (status === 'accepted') {
    return {
      label: 'Accepted',
      className: 'border-[color:var(--g)]/30 bg-[color:var(--g)]/10 text-[color:var(--g)]',
    };
  }
  if (status === 'expired') {
    return {
      label: 'Expired',
      className: 'border-[color:var(--a)]/30 bg-[color:var(--a)]/10 text-[color:var(--a)]',
    };
  }
  return {
    label: status === 'cancelled' ? 'Revoked' : status,
    className: 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t3)]',
  };
}

function formatInviteDate(iso?: string | null) {
  if (!iso) return '0';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '0';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatAgo(iso?: string | null) {
  if (!iso) return 'No course activity';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'No course activity';
  const days = Math.max(0, Math.round((Date.now() - date.getTime()) / 86_400_000));
  if (days === 0) return 'Updated today';
  if (days === 1) return 'Updated yesterday';
  return `Updated ${days}d ago`;
}

const SECTION_TABS = [
  { id: 'managers' as const, label: 'Managers' },
  { id: 'invitations' as const, label: 'Invitations' },
  { id: 'salesreps' as const, label: 'Sales reps' },
];

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'managers';
}

/* ─── Main page ─────────────────────────────────────────────── */

export function OwnerManagersPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
  const { activeId } = useOwnerActiveBranch();
  const [q, setQ] = useState('');
  const [storeFilter, setStoreFilter] = useState('all');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteStoreId, setInviteStoreId] = useState<string | null>(null);
  const [hireRole, setHireRole] = useState<'admin' | 'salesrep'>('admin');
  const { toast, show } = useSettingsToast();
  const kpi = useOwnerKpiDrawer<'managers' | 'courses' | 'queue' | 'coverage'>();
  const qc = useQueryClient();

  const handleSectionChange = useCallback(
    (next: SectionId) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', next);
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  const openHire = (role: 'admin' | 'salesrep', storeId?: string) => {
    setHireRole(role);
    if (storeId) setInviteStoreId(storeId);
    setInviteOpen(true);
  };

  useEffect(() => {
    const store = searchParams.get('store');
    const invite = searchParams.get('invite');
    if (invite !== '1' && !store) return;
    if (store) setInviteStoreId(store);
    setHireRole('admin');
    setInviteOpen(true);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('invite');
    params.delete('store');
    const qs = params.toString();
    router.replace(qs ? `?${qs}` : '/owner/managers', { scroll: false });
  }, [searchParams, router]);

  const dealershipQuery = useQuery({
    queryKey: ['owner-dealerships'],
    queryFn: async () => {
      const res = await listDealerships();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load locations');
      return res.data;
    },
  });

  const managersQuery = useQuery({
    queryKey: ['owner-managers', activeId ?? 'none'],
    queryFn: async () => {
      const res = await api.get<ManagerRow[]>('/api/owner/managers');
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load managers');
      const dealerships = dealershipQuery.data ?? [];
      return (res.data ?? []).map((m) => ({
        ...m,
        dealership_name:
          m.dealership_name ??
          dealerships.find((d) => d.id === m.organization_id)?.name ??
          undefined,
      }));
    },
    enabled: !!dealershipQuery.data,
  });

  const invitationsQuery = useQuery({
    queryKey: ['owner-invitations'],
    queryFn: async () => {
      const res = await api.get<OwnerInvitationsPayload>('/api/owner/invitations');
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load invitations');
      return res.data;
    },
  });

  const invitations = useMemo(
    () => invitationsQuery.data?.invitations ?? [],
    [invitationsQuery.data?.invitations],
  );
  const pendingInviteCount = invitationsQuery.data?.pending_count ?? 0;

  const revokeInvite = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post<OwnerInvitationsPayload>(`/api/owner/invitations/${id}/revoke`);
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not revoke invitation');
      return res.data;
    },
    onSuccess: (data) => {
      qc.setQueryData(['owner-invitations'], data);
      show('Invitation revoked', 'success');
    },
    onError: (err) => {
      show(err instanceof Error ? err.message : 'Could not revoke invitation', 'error');
    },
  });

  const resendInvite = useMutation({
    mutationFn: async (row: OwnerInvitationRow) => {
      const res = await sendInvitations(
        [row.email],
        row.role === 'admin' || row.role === 'manager' ? 'admin' : 'salesrep',
        row.organization_id,
      );
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not resend invitation');
      if (res.data.failed?.length) {
        throw new Error(res.data.failed.map((f) => `${f.email}: ${f.error}`).join(' · '));
      }
      if (!res.data.sent?.length) {
        throw new Error(
          res.data.requires_payment ? 'Seat limit reached for this store.' : 'Invite was not sent.',
        );
      }
      return res.data;
    },
    onSuccess: async (data) => {
      await qc.invalidateQueries({ queryKey: ['owner-invitations'] });
      show(
        data.email_provider_configured === false
          ? 'Invite refreshed. Email delivery is not configured, so they will not get a message until Resend is set up.'
          : 'Invite resent. They should get another email shortly.',
        'success',
      );
    },
    onError: (err) => {
      show(err instanceof Error ? err.message : 'Could not resend invitation', 'error');
    },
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

  const filteredInvites = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return invitations.filter((inv) => {
      if (storeFilter !== 'all' && inv.organization_id !== storeFilter) return false;
      if (!needle) return true;
      return [inv.email, inv.dealership_name, inv.role, inv.status, inv.inviter_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [invitations, q, storeFilter]);

  const loading = managersQuery.isLoading || dealershipQuery.isLoading;
  const coursesThisWeek = managers.reduce((n, m) => n + (m.courses_this_week ?? 0), 0);
  const pendingReviews = managers.reduce((n, m) => n + (m.pending_reviews ?? 0), 0);
  const coursesCreated = managers.reduce((n, m) => n + (m.courses_created ?? 0), 0);

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Operations"
        title="Team & Managers"
        subtitle="See what store admins are running this week, hire into the rooftop, and watch the sales rep leaderboard."
        meta={
          !loading && managersQuery.isSuccess ? (
            <>
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                {managers.length}
              </span>{' '}
              manager{managers.length !== 1 ? 's' : ''}
              {pendingInviteCount > 0 ? (
                <>
                  {' '}
                  ·{' '}
                  <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {pendingInviteCount}
                  </span>{' '}
                  pending invite{pendingInviteCount !== 1 ? 's' : ''}
                </>
              ) : null}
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
            </>
          ) : null
        }
        action={
          <button
            type="button"
            onClick={() => openHire(section === 'salesreps' ? 'salesrep' : 'admin')}
            className={cn(SETTINGS_PRIMARY_BUTTON, 'flex shrink-0 items-center gap-2')}
          >
            <UserPlus className="size-4" aria-hidden />
            {section === 'salesreps' ? 'Hire sales rep' : 'Invite manager'}
          </button>
        }
      />

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'Managers',
                value: ownerKpiCount(loading, managers.length),
                caption: 'Store admins on this rooftop',
                icon: Users,
                iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                onClick: () => {
                  if (kpi.kind !== 'managers') handleSectionChange('managers');
                  kpi.toggle('managers');
                },
                selected: kpi.kind === 'managers',
              },
              {
                title: 'Courses this week',
                value: ownerKpiCount(loading, coursesThisWeek),
                caption: `${coursesCreated} in their libraries`,
                icon: BookOpen,
                iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                onClick: () => {
                  if (kpi.kind !== 'courses') handleSectionChange('managers');
                  kpi.toggle('courses');
                },
                selected: kpi.kind === 'courses',
              },
              {
                title: 'Coaching queue',
                value: ownerKpiCount(loading, pendingReviews),
                caption:
                  pendingReviews > 0 ? 'Flags waiting on managers' : 'No pending reviews',
                icon: Clock3,
                iconShell:
                  pendingReviews > 0
                    ? WORKSPACE_KPI_ICON_SHELL.amber
                    : WORKSPACE_KPI_ICON_SHELL.emerald,
                onClick: () => {
                  if (kpi.kind !== 'queue') handleSectionChange('managers');
                  kpi.toggle('queue');
                },
                selected: kpi.kind === 'queue',
              },
              {
                title: 'Need a manager',
                value: ownerKpiCount(loading, storesNeedingManager),
                caption:
                  storesNeedingManager > 0
                    ? 'Invite an admin for each open store'
                    : 'Every store has coverage',
                icon: Shield,
                iconShell:
                  storesNeedingManager > 0
                    ? WORKSPACE_KPI_ICON_SHELL.amber
                    : WORKSPACE_KPI_ICON_SHELL.emerald,
                onClick: () => {
                  if (kpi.kind !== 'coverage') handleSectionChange('managers');
                  kpi.toggle('coverage');
                },
                selected: kpi.kind === 'coverage',
              },
            ]}
          />
        }
        tabs={
          <PageSectionTabBar
            tabs={SECTION_TABS}
            active={section}
            onChange={handleSectionChange}
            ariaLabel="Team sections"
            className="overflow-x-auto"
          />
        }
      >
      {section === 'salesreps' ? (
          <RankingsTabContent asManager embedded />
      ) : section === 'invitations' ? (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]"
                aria-hidden
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by email, store, or status…"
                className="h-11 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] pl-10 pr-10 text-sn-sm text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)]/50"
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
              className="w-full sm:w-[16rem]"
            />
          </div>
          {invitationsQuery.isError ? (
            <PeopleEmptyState
              icon={Mail}
              title="Could not load invitations"
              detail={
                (invitationsQuery.error as Error)?.message ?? 'Refresh and try again.'
              }
            />
          ) : invitations.length === 0 ? (
            <PeopleEmptyState
              icon={Mail}
              title="No invitations yet"
              detail="Send an invite from Invite manager. It will show here as pending until they accept, it expires, or you revoke it."
            />
          ) : filteredInvites.length === 0 ? (
            <PeopleEmptyState
              icon={Mail}
              title="No matching invitations"
              detail="Try another store filter or search."
            />
          ) : (
            <div className={OWNER_TABLE_SHELL_CLASS}>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>Store</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Sent</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredInvites.map((inv) => {
                      const status = inviteStatusMeta(inv.status);
                      const busy =
                        (revokeInvite.isPending && revokeInvite.variables === inv.id) ||
                        (resendInvite.isPending && resendInvite.variables?.id === inv.id);
                      return (
                        <AnimatedTableRow key={inv.id}>
                          <TableCell>
                            <p className="font-medium text-[color:var(--t1)]">{inv.email}</p>
                            <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                              {inv.inviter_name ? `Invited by ${inv.inviter_name}` : 'Owner invite'}
                            </p>
                          </TableCell>
                          <TableCell className="text-[color:var(--t2)]">
                            {inv.dealership_name}
                          </TableCell>
                          <TableCell>{roleLabel(inv.role)}</TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'inline-flex rounded-full border px-2 py-0.5 text-sn-xs font-medium',
                                status.className,
                              )}
                            >
                              {status.label}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-[color:var(--t2)]">
                            {formatInviteDate(inv.created_at)}
                            {inv.status === 'pending' ? (
                              <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">
                                Expires {formatInviteDate(inv.expires_at)}
                              </span>
                            ) : inv.status === 'accepted' ? (
                              <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">
                                Joined {formatInviteDate(inv.accepted_at)}
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-right">
                            {inv.status === 'pending' ? (
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => resendInvite.mutate(inv)}
                                  className="rounded-lg border border-[color:var(--line2)] px-2.5 py-1.5 text-sn-xs font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)] disabled:opacity-50"
                                >
                                  Resend
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => revokeInvite.mutate(inv.id)}
                                  className="rounded-lg border border-[color:var(--r)]/30 px-2.5 py-1.5 text-sn-xs font-medium text-[color:var(--r)] hover:bg-[color:var(--r)]/10 disabled:opacity-50"
                                >
                                  Revoke
                                </button>
                              </div>
                            ) : (
                              <span className="text-sn-xs text-[color:var(--t3)]" />
                            )}
                          </TableCell>
                        </AnimatedTableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <p className="border-t border-[color:var(--line2)] px-4 py-3.5 text-sn-base text-muted-foreground sm:px-5">
                Showing{' '}
                <span className="font-medium tabular-nums text-foreground">
                  {filteredInvites.length}
                </span>{' '}
                of{' '}
                <span className="font-medium tabular-nums text-foreground">{invitations.length}</span>
                {pendingInviteCount > 0 ? (
                  <>
                    {' '}
                    ·{' '}
                    <span className="font-medium tabular-nums text-foreground">
                      {pendingInviteCount}
                    </span>{' '}
                    pending
                  </>
                ) : null}
              </p>
            </div>
          )}
        </div>
      ) : (
      <div className="space-y-5">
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
              className="h-11 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] pl-10 pr-10 text-sn-sm text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)]/50"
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

        {managersQuery.isError ? (
          <div className={cn(OWNER_TABLE_SHELL_CLASS, 'px-5 py-8')}>
            <p className="text-sn-sm text-[color:var(--t3)]">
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
        ) : managersQuery.isLoading && !managersQuery.data ? null : filtered.length === 0 ? (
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
                  onClick={() => openHire('admin')}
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
              <Table className="min-w-[960px] text-left" containerClassName="overflow-visible">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-12 min-w-[200px] px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                      Manager
                    </TableHead>
                    <TableHead className="h-12 min-w-[200px] px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                      Doing now
                    </TableHead>
                    <TableHead className="h-12 min-w-[140px] px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                      This week
                    </TableHead>
                    <TableHead className="h-12 min-w-[140px] px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                      Courses
                    </TableHead>
                    <TableHead className="h-12 min-w-[140px] px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                      Store
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody key={`${storeFilter}:${q}:${filtered.length}`}>
                  {filtered.map((m, i) => (
                    <AnimatedTableRow key={m.id} index={i}>
                      <TableCell className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-[9px] bg-[color:var(--bt)] text-sn-xs font-bold text-[color:var(--blue)]">
                            {initialsFor(m)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sn-base font-semibold">
                              {m.full_name?.trim() || '0'}
                            </p>
                            <p className="truncate text-sn-xs text-[color:var(--t2)]">{m.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <p className="text-sn-base">{m.focus || '0'}</p>
                        <p className="mt-0.5 text-sn-xs text-[color:var(--t2)]">
                          {formatAgo(m.last_course_at)}
                        </p>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-sn-base tabular-nums">
                        {m.courses_this_week ?? 0} courses
                        <span className="block text-sn-xs font-normal text-[color:var(--t2)]">
                          {m.enrollments_this_week ?? 0} new enrollments
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-sn-base tabular-nums">
                        {m.courses_created ?? 0} created
                        <span className="block text-sn-xs font-normal text-[color:var(--t2)]">
                          {m.courses_published ?? 0} published
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <span className="inline-flex max-w-[220px] items-center gap-1.5 truncate text-sn-base">
                          <Building2
                            className="size-3.5 shrink-0 text-[color:var(--t3)]"
                            aria-hidden
                          />
                          <span className="truncate">{m.dealership_name ?? '0'}</span>
                        </span>
                        <span className="mt-1 block text-sn-xs text-[color:var(--t2)]">
                          {roleLabel(m.role)}
                          {(m.pending_reviews ?? 0) > 0
                            ? ` · ${m.pending_reviews} in queue`
                            : ''}
                        </span>
                      </TableCell>
                    </AnimatedTableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="border-t border-[color:var(--line2)] px-4 py-3.5 text-sn-base text-muted-foreground sm:px-5">
              Showing{' '}
              <span className="font-medium tabular-nums text-foreground">{filtered.length}</span> of{' '}
              <span className="font-medium tabular-nums text-foreground">{managers.length}</span>
            </p>
          </div>
        )}
      </div>
      )}
      </OwnerPageStack>
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        value={
          kpi.kind === 'managers'
            ? ownerKpiCount(loading, managers.length)
            : kpi.kind === 'courses'
              ? ownerKpiCount(loading, coursesThisWeek)
              : kpi.kind === 'queue'
                ? ownerKpiCount(loading, pendingReviews)
                : kpi.kind === 'coverage'
                  ? ownerKpiCount(loading, storesNeedingManager)
                  : undefined
        }
        title={
          kpi.kind === 'managers'
            ? 'Managers on the floor'
            : kpi.kind === 'courses'
              ? 'Who published this week'
              : kpi.kind === 'queue'
                ? 'Review queue by manager'
                : 'Stores with no manager'
        }
        listTitle={
          kpi.kind === 'coverage'
            ? 'Stores without an admin'
            : kpi.kind === 'queue'
              ? 'Managers with a backlog'
              : kpi.kind === 'courses'
                ? 'Published this week'
                : 'Store admins'
        }
        why={
          kpi.kind === 'managers'
            ? 'Store admins Hatch sees on each rooftop. Not HR headcount.'
            : kpi.kind === 'courses'
              ? 'Live Hatch publishes this week. Zero means that store is not shipping training.'
              : kpi.kind === 'queue'
                ? 'Learner submissions waiting on that manager. Oldest hours show stuck coaching.'
                : 'No store admin. Invite from this list so coaching can run.'
        }
        stats={
          kpi.kind === 'coverage'
            ? [
                { label: 'Uncovered', value: String(storesNeedingManager) },
                { label: 'Covered', value: String(storesCovered) },
                { label: 'Rooftops', value: String(dealerships.length) },
              ]
            : kpi.kind === 'queue'
              ? [
                  { label: 'Pending reviews', value: String(pendingReviews) },
                  {
                    label: 'Managers with a queue',
                    value: String(managers.filter((m) => (m.pending_reviews ?? 0) > 0).length),
                  },
                  { label: 'Managers', value: String(managers.length) },
                ]
              : kpi.kind === 'courses'
                ? [
                    { label: 'This week', value: String(coursesThisWeek) },
                    { label: 'Created (all time)', value: String(coursesCreated) },
                    {
                      label: 'Managers who shipped',
                      value: String(managers.filter((m) => (m.courses_this_week ?? 0) > 0).length),
                    },
                  ]
                : [
                    { label: 'Managers', value: String(managers.length) },
                    { label: 'Stores covered', value: `${storesCovered}/${dealerships.length}` },
                    { label: 'Pending reviews', value: String(pendingReviews) },
                  ]
        }
        items={
          kpi.kind === 'coverage'
            ? dealerships
                .filter((d) => !coveredStoreIds.has(d.id))
                .map((d) => ({
                  id: d.id,
                  title: d.name,
                  detail: d.brand ?? 'No admin assigned',
                  trailing: 'Invite',
                  onSelect: () => {
                    openHire('admin', d.id);
                    kpi.clear();
                  },
                }))
            : kpi.kind === 'queue'
              ? managers
                  .filter((m) => (m.pending_reviews ?? 0) > 0)
                  .slice()
                  .sort((a, b) => (b.pending_reviews ?? 0) - (a.pending_reviews ?? 0))
                  .map((m) => ({
                    id: m.id,
                    title: m.full_name?.trim() || m.email,
                    detail: [
                      m.dealership_name ?? m.email,
                      m.oldest_pending_hours != null
                        ? `oldest ${Math.round(m.oldest_pending_hours)}h`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                    trailing: `${m.pending_reviews ?? 0} pending`,
                  }))
              : kpi.kind === 'courses'
                ? managers
                    .filter((m) => (m.courses_this_week ?? 0) > 0)
                    .slice()
                    .sort((a, b) => (b.courses_this_week ?? 0) - (a.courses_this_week ?? 0))
                    .map((m) => ({
                      id: m.id,
                      title: m.full_name?.trim() || m.email,
                      detail: `${m.dealership_name ?? m.email}${
                        m.enrollments_this_week
                          ? ` · ${m.enrollments_this_week} enrollments`
                          : ''
                      }`,
                      trailing: `${m.courses_this_week ?? 0} course${(m.courses_this_week ?? 0) === 1 ? '' : 's'}`,
                    }))
                : managers.map((m) => ({
                    id: m.id,
                    title: m.full_name?.trim() || m.email,
                    detail: m.dealership_name ?? m.email,
                    trailing: roleLabel(m.role),
                  }))
        }
        empty={
          kpi.kind === 'coverage'
            ? 'Every rooftop has an admin assigned.'
            : kpi.kind === 'queue'
              ? 'No pending reviews in queue.'
              : kpi.kind === 'courses'
                ? 'No publishes this week yet.'
                : 'No managers loaded.'
        }
        footer={
          kpi.kind === 'coverage'
            ? 'Invite an admin for any store on this list.'
            : kpi.kind === 'queue'
              ? 'Clear the manager with the oldest pending hours first.'
              : kpi.kind === 'courses'
                ? 'Missing store? That admin has not published this week.'
                : 'Use Coverage when a rooftop has no admin.'
        }
      />

      <InviteManagerDialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) setInviteStoreId(null);
        }}
        dealerships={dealerships}
        hireRole={hireRole}
        initialDealershipId={inviteStoreId}
        onSent={({ email, storeName, role, emailDelivered }) => {
          handleSectionChange('invitations');
          const who = role === 'admin' ? 'manager' : 'sales rep';
          show(
            emailDelivered
              ? `Invite sent to ${email} for ${storeName}. Status: pending ${who}.`
              : `Invite saved for ${email} at ${storeName}, but email was not delivered. Check Resend on the API.`,
            emailDelivered ? 'success' : 'error',
          );
        }}
      />
      <SettingsToast toast={toast} />
    </div>
  );
}
