'use client';

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Building2, Flame, TrendingUp, UserPlus } from 'lucide-react';
import {
  fetchPortfolioOverview,
  type PortfolioOverview as OverviewData,
} from '@/features/owner-portfolio/api';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { A_BODY, A_META, ViewMotion } from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { cn } from '@/lib/utils';
import { StoresSnapshotTab } from './StoresSnapshotTab';
import { BiggestRisksTab } from './BiggestRisksTab';
import { PortfolioTrendTab } from './PortfolioTrendTab';
import { StoreReportDialog } from './StoreReportDialog';
import { KpiBreakdownDrawer, type KpiDrawerKind } from './KpiBreakdownDrawer';
import { formatAsOf } from './storeSort';
import {
  OwnerNoBranchesEmpty,
  DealershipSwitcher,
  useOwnerActiveBranch,
} from '@/features/owner-portfolio/branch';

type TabId = 'stores' | 'risks' | 'trends';
type RangeKey = '90d' | '6m' | '12m';

const TABS: { id: TabId; label: string }[] = [
  { id: 'stores', label: 'Snapshot' },
  { id: 'risks', label: 'Risks' },
  { id: 'trends', label: 'Trends' },
];

function OverviewSkeleton() {
  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className="mb-2 h-3 w-36 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="mb-6 h-8 w-64 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-[156px] animate-pulse rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]"
          />
        ))}
      </div>
      <div className="mt-6 h-8 w-64 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="mt-6 h-64 animate-pulse rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)]" />
    </div>
  );
}

/**
 * Owner landing — answer "is anything on fire?" in under five seconds.
 */
export function PortfolioOverview() {
  const [tab, setTab] = useState<TabId>('stores');
  const [showResolved, setShowResolved] = useState(false);
  const [trendRange, setTrendRange] = useState<RangeKey>('90d');
  const [compareYoy, setCompareYoy] = useState(false);
  const [reportStoreId, setReportStoreId] = useState<string | null>(null);
  const [kpiDrawer, setKpiDrawer] = useState<KpiDrawerKind>(null);
  const { activeId, hasBranches, isLoading: branchesLoading } = useOwnerActiveBranch();

  const overview = useQuery({
    queryKey: ['owner-overview', activeId ?? 'all', showResolved, trendRange, compareYoy],
    enabled: hasBranches,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const res = await fetchPortfolioOverview({
        includeResolved: showResolved,
        trendRange,
        compareYoy,
      });
      if (res.error || !res.data) throw new Error(res.error || 'Could not load portfolio overview');
      return res.data;
    },
  });

  const data = overview.data;

  const openStore = (dealershipId: string) => {
    setKpiDrawer(null);
    setReportStoreId(dealershipId);
  };

  const openKpi = (kind: NonNullable<KpiDrawerKind>) => {
    // Open from already-loaded overview payload — no refetch.
    setKpiDrawer(kind);
  };

  if (branchesLoading) return <OverviewSkeleton />;

  if (!hasBranches) {
    return <OwnerNoBranchesEmpty />;
  }

  if (overview.isLoading && !data) return <OverviewSkeleton />;

  if ((overview.error || !data) && !overview.isFetching) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <p className={A_BODY}>
          Could not load Portfolio Overview. Refresh once — if it stays blank, the API is still
          failing.
        </p>
      </div>
    );
  }

  if (!data) return <OverviewSkeleton />;

  return (
    <>
      <PortfolioOverviewReady
        data={data}
        branchScoped={Boolean(activeId)}
        tab={tab}
        setTab={setTab}
        showResolved={showResolved}
        setShowResolved={setShowResolved}
        trendRange={trendRange}
        setTrendRange={setTrendRange}
        compareYoy={compareYoy}
        setCompareYoy={setCompareYoy}
        onOpenStore={openStore}
        onOpenKpi={openKpi}
        kpiDrawer={kpiDrawer}
      />
      <StoreReportDialog
        dealershipId={reportStoreId}
        open={Boolean(reportStoreId)}
        onOpenChange={(v) => {
          if (!v) setReportStoreId(null);
        }}
      />
      <KpiBreakdownDrawer
        kind={kpiDrawer}
        stores={data.stores}
        risks={data.risks}
        onClose={() => setKpiDrawer(null)}
        onOpenStore={openStore}
      />
    </>
  );
}

function PortfolioOverviewReady({
  data,
  branchScoped,
  tab,
  setTab,
  showResolved,
  setShowResolved,
  trendRange,
  setTrendRange,
  compareYoy,
  setCompareYoy,
  onOpenStore,
  onOpenKpi,
  kpiDrawer,
}: {
  data: OverviewData;
  branchScoped: boolean;
  tab: TabId;
  setTab: (t: TabId) => void;
  showResolved: boolean;
  setShowResolved: (v: boolean) => void;
  trendRange: RangeKey;
  setTrendRange: (r: RangeKey) => void;
  compareYoy: boolean;
  setCompareYoy: (v: boolean) => void;
  onOpenStore: (id: string) => void;
  onOpenKpi: (k: NonNullable<KpiDrawerKind>) => void;
  kpiDrawer: KpiDrawerKind;
}) {
  const worst = useMemo(
    () =>
      [...data.stores]
        .filter((s) => !s.data_insufficient)
        .sort((a, b) => a.health_score - b.health_score)[0],
    [data.stores],
  );

  const statusMeta: ReactNode = (
    <>
      {data.stores.length} store{data.stores.length !== 1 ? 's' : ''}
      {branchScoped ? ' · selected branch' : null}
      {data.on_fire_count > 0 ? (
        <>
          {' '}
          ·{' '}
          <span className="font-semibold text-[color:var(--r)]">
            {data.on_fire_count} on fire
          </span>
        </>
      ) : (
        <>
          {' '}
          · <span className="font-semibold text-[color:var(--g)]">All clear</span>
        </>
      )}
      {worst && !branchScoped ? (
        <>
          {' '}
          · Weakest:{' '}
          <span className="font-medium text-[color:var(--t1)]">{worst.dealership_name}</span>
        </>
      ) : null}
    </>
  );

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow={branchScoped ? 'Branch' : 'Executive Suite'}
        title="Portfolio Health"
        subtitle={
          branchScoped && data.stores[0]
            ? `Health snapshot for ${data.stores[0].dealership_name}.`
            : `Health snapshot for ${data.group_name}.`
        }
        meta={statusMeta}
        action={
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5">
            <DealershipSwitcher placement="header" />
            <Link
              href="/owner/managers"
              className={cn(
                SETTINGS_PRIMARY_BUTTON,
                'inline-flex h-10 items-center gap-1.5 whitespace-nowrap',
              )}
            >
              <UserPlus className="size-3.5" aria-hidden />
              Invite manager
            </Link>
          </div>
        }
      />

      <ViewMotion className="mt-8">
        <section aria-label="Portfolio pulse" className="shrink-0">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <WorkspaceKpiStatisticCard
              title="Stores on fire"
              valueDisplay={String(data.on_fire_count)}
              comparisonLead=""
              priorDisplay={
                data.on_fire_count === 0
                  ? 'Health ≥ 50 across the board'
                  : `${data.watch_count} more on watch`
              }
              priorMuted
              headerIcon={Flame}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
              motionDelayMs={0}
              onClick={() => onOpenKpi('on_fire')}
              selected={kpiDrawer === 'on_fire'}
              ariaLabel="Open stores on fire breakdown"
              valueClassName={
                data.on_fire_count > 0 ? 'text-[color:var(--r)]' : undefined
              }
            />
            <WorkspaceKpiStatisticCard
              title="Open risks"
              valueDisplay={String(data.risks.filter((risk) => risk.status !== 'resolved').length)}
              comparisonLead=""
              priorDisplay="Needs intervention"
              priorMuted
              headerIcon={AlertTriangle}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.amber}
              motionDelayMs={0}
              onClick={() => onOpenKpi('risk_impact')}
              selected={kpiDrawer === 'risk_impact'}
              ariaLabel="Open risk impact breakdown"
              valueClassName={data.risks.some((risk) => risk.status !== 'resolved') ? 'text-[color:var(--a)]' : undefined}
            />
            <WorkspaceKpiStatisticCard
              title="Rooftops tracked"
              valueDisplay={String(data.stores.length)}
              comparisonLead=""
              priorDisplay={
                data.regions.length
                  ? data.regions.slice(0, 4).join(' · ')
                  : 'Across your group'
              }
              priorMuted
              headerIcon={Building2}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
              motionDelayMs={0}
              onClick={() => onOpenKpi('rooftops')}
              selected={kpiDrawer === 'rooftops'}
              ariaLabel="Open rooftops health breakdown"
            />
          </div>
        </section>

        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-[color:var(--line2)]">
          <div
            role="tablist"
            aria-label="Portfolio overview sections"
            className="flex gap-1"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  '-mb-px border-b-2 px-3.5 py-2.5 text-[13px] font-semibold transition-colors',
                  tab === t.id
                    ? 'border-[color:var(--blue)] text-[color:var(--t1)]'
                    : 'border-transparent text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="shrink-0 pb-2.5 text-[12px] font-medium tabular-nums text-[color:var(--t2)]">
            {formatAsOf(data.as_of)}
          </p>
        </div>

        <div role="tabpanel" className="relative z-0 min-h-[320px] pt-1">
          {tab === 'stores' ? (
            <StoresSnapshotTab
              stores={data.stores}
              regions={data.regions}
              storeTypes={data.store_types ?? []}
              asOf={data.as_of}
              onOpenStore={onOpenStore}
            />
          ) : null}
          {tab === 'risks' ? (
            <BiggestRisksTab
              risks={data.risks}
              showResolved={showResolved}
              onToggleResolved={setShowResolved}
              onViewDetail={onOpenStore}
              resolvedLastWeek={data.resolved_last_week ?? 0}
            />
          ) : null}
          {tab === 'trends' ? (
            <PortfolioTrendTab
              trends={data.trends}
              range={trendRange}
              compareYoy={compareYoy}
              onRangeChange={setTrendRange}
              onCompareChange={setCompareYoy}
            />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[color:var(--line2)] pt-4">
          <Link
            href="/owner/leaderboards"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--blue)] transition-colors hover:underline"
          >
            <TrendingUp className="size-3.5" aria-hidden />
            Leaderboards
          </Link>
          <Link
            href="/owner/benchmarking"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)] hover:underline"
          >
            Full benchmarking
          </Link>
          <p className={A_META}>Open any store for the full branch report.</p>
        </div>
      </ViewMotion>
    </div>
  );
}
