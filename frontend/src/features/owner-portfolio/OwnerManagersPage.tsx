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
import { listDealerships, selectDealership } from '@/features/owner-portfolio/api';
import { DealershipSwitcher, useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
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

/* ─── Invite dialog ─────────────────────────────────────────── */

interface InviteManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dealerships: { id: string; name: string; brand: string | null }[];
  hireRole: 'admin' | 'salesrep';
}

function InviteManagerDialog({
  open,
  onOpenChange,
  dealerships,
  hireRole,
}: InviteManagerDialogProps) {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [dealershipId, setDealershipId] = useState(dealerships[0]?.id ?? '');
  const hiringManager = hireRole === 'admin';

  useEffect(() => {
    if (!dealershipId && dealerships[0]?.id) setDealershipId(dealerships[0].id);
  }, [dealerships, dealershipId]);

  const invite = useMutation({
    mutationFn: async () => {
      const selectRes = await selectDealership(dealershipId);
      if (selectRes.error) throw new Error(selectRes.error);
      writeActiveUnitId(dealershipId);
      const res = await sendInvitations([email.trim().toLowerCase()], hireRole, dealershipId);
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
            {hiringManager ? 'Invite a manager' : 'Hire a sales rep'}
          </DialogTitle>
          <DialogDescription className="text-[13px] text-[color:var(--t3)]">
            {hiringManager ? (
              <>
                They receive a set-up email and get the <strong>Admin</strong> role for the selected
                store.
              </>
            ) : (
              <>
                They receive a set-up email and join that store as a <strong>sales rep</strong>.
              </>
            )}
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
              placeholder={hiringManager ? 'manager@dealership.com' : 'rep@dealership.com'}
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
              {hiringManager
                ? 'Admin access is scoped to that store. You keep cross-store visibility as Owner.'
                : 'They will appear on this rooftop’s sales-rep leaderboard after they practice.'}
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
  const [hireRole, setHireRole] = useState<'admin' | 'salesrep'>('admin');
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

  const openHire = (role: 'admin' | 'salesrep') => {
    setHireRole(role);
    setInviteOpen(true);
  };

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
  const coursesThisWeek = managers.reduce((n, m) => n + (m.courses_this_week ?? 0), 0);
  const pendingReviews = managers.reduce((n, m) => n + (m.pending_reviews ?? 0), 0);
  const coursesCreated = managers.reduce((n, m) => n + (m.courses_created ?? 0), 0);

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Operations"
        title="Team & Managers"
        subtitle="See what store admins are running this week, hire into the rooftop, and watch the sales-rep leaderboard."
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
              onClick={() => openHire(section === 'salesreps' ? 'salesrep' : 'admin')}
              disabled={dealerships.length === 0}
              className={cn(SETTINGS_PRIMARY_BUTTON, 'flex shrink-0 items-center gap-2')}
            >
              <UserPlus className="size-4" aria-hidden />
              {section === 'salesreps' ? 'Hire sales rep' : 'Invite manager'}
            </button>
          </div>
        }
      />

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'Managers',
                value: loading ? '—' : String(managers.length),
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
                value: loading ? '—' : String(coursesThisWeek),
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
                value: loading ? '—' : String(pendingReviews),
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

        {managersQuery.isError ? (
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
              <Table className="min-w-[960px] text-left" containerClassName="overflow-visible">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-12 min-w-[200px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Manager
                    </TableHead>
                    <TableHead className="h-12 min-w-[200px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Doing now
                    </TableHead>
                    <TableHead className="h-12 min-w-[140px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      This week
                    </TableHead>
                    <TableHead className="h-12 min-w-[140px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Courses
                    </TableHead>
                    <TableHead className="h-12 min-w-[140px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Store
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
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold">
                              {m.full_name?.trim() || '—'}
                            </p>
                            <p className="truncate text-[12px] text-[color:var(--t2)]">{m.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <p className="text-[14px]">{m.focus || '—'}</p>
                        <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                          {formatAgo(m.last_course_at)}
                        </p>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-[14px] tabular-nums">
                        {m.courses_this_week ?? 0} courses
                        <span className="block text-[12px] font-normal text-[color:var(--t2)]">
                          {m.enrollments_this_week ?? 0} new enrollments
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-[14px] tabular-nums">
                        {m.courses_created ?? 0} created
                        <span className="block text-[12px] font-normal text-[color:var(--t2)]">
                          {m.courses_published ?? 0} published
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <span className="inline-flex max-w-[220px] items-center gap-1.5 truncate text-[14px]">
                          <Building2
                            className="size-3.5 shrink-0 text-[color:var(--t3)]"
                            aria-hidden
                          />
                          <span className="truncate">{m.dealership_name ?? '—'}</span>
                        </span>
                        <span className="mt-1 block text-[12px] text-[color:var(--t2)]">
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
            <p className="border-t border-[color:var(--line2)] px-4 py-3.5 text-[14px] text-muted-foreground sm:px-5">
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
        title={
          kpi.kind === 'managers'
            ? 'Managers'
            : kpi.kind === 'courses'
              ? 'Courses this week'
              : kpi.kind === 'queue'
                ? 'Coaching queue'
                : 'Stores needing a manager'
        }
        items={
          kpi.kind === 'coverage'
            ? dealerships
                .filter((d) => !coveredStoreIds.has(d.id))
                .map((d) => ({
                  id: d.id,
                  title: d.name,
                  detail: d.brand ?? 'No admin assigned',
                  onSelect: () => {
                    openHire('admin');
                    kpi.clear();
                  },
                }))
            : kpi.kind === 'queue'
              ? managers
                  .filter((m) => (m.pending_reviews ?? 0) > 0)
                  .map((m) => ({
                    id: m.id,
                    title: m.full_name?.trim() || m.email,
                    detail: m.dealership_name ?? m.email,
                    trailing: String(m.pending_reviews ?? 0),
                  }))
              : kpi.kind === 'courses'
                ? managers
                    .filter((m) => (m.courses_this_week ?? 0) > 0)
                    .map((m) => ({
                      id: m.id,
                      title: m.full_name?.trim() || m.email,
                      detail: m.dealership_name ?? m.email,
                      trailing: String(m.courses_this_week ?? 0),
                    }))
                : managers.map((m) => ({
                    id: m.id,
                    title: m.full_name?.trim() || m.email,
                    detail: m.dealership_name ?? m.email,
                    trailing: roleLabel(m.role),
                  }))
        }
      />

      <InviteManagerDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        dealerships={dealerships}
        hireRole={hireRole}
      />
    </div>
  );
}
