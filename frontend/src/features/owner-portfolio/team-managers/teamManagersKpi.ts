import type { OwnerKpiListItem, OwnerKpiStat } from '@/features/owner-portfolio/ownerKpiTypes';

export type TeamManagerRow = {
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
};

export type TeamDealershipRow = {
  id: string;
  name: string;
  brand: string | null;
};

export type TeamManagersKpiKind = 'managers' | 'courses' | 'queue' | 'coverage';

export type TeamManagersScope = {
  branchId: string | null;
  branchName: string | null;
};

export type TeamManagersKpiContext = {
  managers: TeamManagerRow[];
  dealerships: TeamDealershipRow[];
  coveredStoreIds: Set<string>;
  pendingInviteCount: number;
  scope: TeamManagersScope;
};

export type TeamManagersKpiTotals = {
  scopeLabel: string;
  managerCount: number;
  storesCovered: number;
  storeCount: number;
  storesNeedingManager: number;
  coursesThisWeek: number;
  coursesCreated: number;
  managersPublishedWeek: number;
  enrollmentsThisWeek: number;
  pendingReviews: number;
  managersWithQueue: number;
  maxOldestPendingHours: number | null;
  pendingInvites: number;
};

function scopeManagers(rows: TeamManagerRow[], branchId: string | null): TeamManagerRow[] {
  if (!branchId) return rows;
  return rows.filter((m) => m.organization_id === branchId);
}

function scopeDealerships(rows: TeamDealershipRow[], branchId: string | null): TeamDealershipRow[] {
  if (!branchId) return rows;
  return rows.filter((d) => d.id === branchId);
}

export function buildTeamManagersKpiContext(
  managers: TeamManagerRow[],
  dealerships: TeamDealershipRow[],
  pendingInviteCount: number,
  scope: TeamManagersScope,
): TeamManagersKpiContext {
  const scopedManagers = scopeManagers(managers, scope.branchId);
  const scopedDeals = scopeDealerships(dealerships, scope.branchId);
  const covered = new Set<string>();
  for (const m of scopedManagers) {
    if (m.organization_id) covered.add(m.organization_id);
  }
  return {
    managers: scopedManagers,
    dealerships: scopedDeals,
    coveredStoreIds: covered,
    pendingInviteCount,
    scope,
  };
}

export function computeTeamManagersKpiTotals(ctx: TeamManagersKpiContext): TeamManagersKpiTotals {
  const { managers, dealerships, coveredStoreIds, pendingInviteCount, scope } = ctx;
  const withQueue = managers.filter((m) => (m.pending_reviews ?? 0) > 0);
  const oldestHours = withQueue
    .map((m) => m.oldest_pending_hours)
    .filter((h): h is number => h != null);

  return {
    scopeLabel: scope.branchName ?? 'Portfolio',
    managerCount: managers.length,
    storesCovered: coveredStoreIds.size,
    storeCount: dealerships.length,
    storesNeedingManager: Math.max(0, dealerships.length - coveredStoreIds.size),
    coursesThisWeek: managers.reduce((n, m) => n + (m.courses_this_week ?? 0), 0),
    coursesCreated: managers.reduce((n, m) => n + (m.courses_created ?? 0), 0),
    managersPublishedWeek: managers.filter((m) => (m.courses_this_week ?? 0) > 0).length,
    enrollmentsThisWeek: managers.reduce((n, m) => n + (m.enrollments_this_week ?? 0), 0),
    pendingReviews: managers.reduce((n, m) => n + (m.pending_reviews ?? 0), 0),
    managersWithQueue: withQueue.length,
    maxOldestPendingHours: oldestHours.length ? Math.max(...oldestHours) : null,
    pendingInvites: pendingInviteCount,
  };
}

function roleLabel(role: string): string {
  if (role === 'admin' || role === 'manager') return 'Store admin';
  return role;
}

export function buildTeamManagersKpiDrawerReport(
  kind: TeamManagersKpiKind,
  ctx: TeamManagersKpiContext,
  opts?: { onInviteStore?: (storeId: string) => void },
): {
  title: string;
  value: string;
  subtitle: string;
  why: string;
  listTitle: string;
  footer: string;
  empty: string;
  stats: OwnerKpiStat[];
  items?: OwnerKpiListItem[];
  wide: boolean;
} {
  const totals = computeTeamManagersKpiTotals(ctx);
  const { managers, dealerships, coveredStoreIds } = ctx;

  switch (kind) {
    case 'managers':
      return {
        title: 'Store admins',
        value: String(totals.managerCount),
        subtitle: totals.scopeLabel,
        why: 'Hatch store admins on each rooftop — not HR headcount.',
        listTitle: 'Managers',
        footer: 'Use Coverage when a rooftop has no admin.',
        empty: 'No managers loaded.',
        wide: managers.length > 8,
        stats: [
          { label: 'Managers', value: String(totals.managerCount) },
          {
            label: 'Stores covered',
            value: `${totals.storesCovered}/${totals.storeCount}`,
          },
          { label: 'Pending reviews', value: String(totals.pendingReviews) },
        ],
        items: managers.map((m) => ({
          id: m.id,
          title: m.full_name?.trim() || m.email,
          detail: m.dealership_name ?? m.email,
          trailing: roleLabel(m.role),
        })),
      };
    case 'courses':
      return {
        title: 'Published this week',
        value: String(totals.coursesThisWeek),
        subtitle: totals.scopeLabel,
        why: 'Live Hatch publishes this week. Zero means that store is not shipping training.',
        listTitle: 'Who shipped',
        footer: 'Missing store? That admin has not published this week.',
        empty: 'No publishes this week yet.',
        wide: false,
        stats: [
          { label: 'This week', value: String(totals.coursesThisWeek) },
          { label: 'All-time created', value: String(totals.coursesCreated) },
          { label: 'Managers active', value: String(totals.managersPublishedWeek) },
        ],
        items: managers
          .filter((m) => (m.courses_this_week ?? 0) > 0)
          .slice()
          .sort((a, b) => (b.courses_this_week ?? 0) - (a.courses_this_week ?? 0))
          .map((m) => ({
            id: m.id,
            title: m.full_name?.trim() || m.email,
            detail: `${m.dealership_name ?? m.email}${
              m.enrollments_this_week ? ` · ${m.enrollments_this_week} enrollments` : ''
            }`,
            trailing: `${m.courses_this_week ?? 0} course${(m.courses_this_week ?? 0) === 1 ? '' : 's'}`,
          })),
      };
    case 'queue':
      return {
        title: 'Coaching queue',
        value: String(totals.pendingReviews),
        subtitle: totals.scopeLabel,
        why: 'Learner submissions waiting on a manager. Oldest hours show stuck coaching.',
        listTitle: 'Managers with backlog',
        footer: 'Clear the manager with the oldest pending hours first.',
        empty: 'No pending reviews in queue.',
        wide: totals.managersWithQueue > 8,
        stats: [
          { label: 'Pending', value: String(totals.pendingReviews) },
          { label: 'Managers', value: String(totals.managersWithQueue) },
          {
            label: 'Oldest',
            value:
              totals.maxOldestPendingHours != null
                ? `${Math.round(totals.maxOldestPendingHours)}h`
                : '—',
          },
        ],
        items: managers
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
          })),
      };
    case 'coverage':
      return {
        title: 'Need a manager',
        value: String(totals.storesNeedingManager),
        subtitle: totals.scopeLabel,
        why: 'No store admin assigned. Invite so coaching can run.',
        listTitle: 'Stores without an admin',
        footer: 'Invite an admin for any store on this list.',
        empty: 'Every rooftop has an admin assigned.',
        wide: totals.storesNeedingManager > 6,
        stats: [
          { label: 'Uncovered', value: String(totals.storesNeedingManager) },
          { label: 'Covered', value: String(totals.storesCovered) },
          { label: 'Pending invites', value: String(totals.pendingInvites) },
        ],
        items: dealerships
          .filter((d) => !coveredStoreIds.has(d.id))
          .map((d) => ({
            id: d.id,
            title: d.name,
            detail: d.brand ?? 'No admin assigned',
            trailing: 'Invite',
            onSelect: opts?.onInviteStore ? () => opts.onInviteStore!(d.id) : undefined,
          })),
      };
  }
}
