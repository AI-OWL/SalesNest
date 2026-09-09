'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  Flame,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import {
  fetchPortfolioOverview,
  type PortfolioOverview as OverviewData,
} from '@/features/owner-portfolio/api';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  A_BODY,
  A_META,
  ViewMotion,
} from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { StoresSnapshotTab } from './StoresSnapshotTab';
import { BiggestRisksTab } from './BiggestRisksTab';
import { PortfolioTrendTab } from './PortfolioTrendTab';
import { StoreReportDialog } from './StoreReportDialog';
import { KpiBreakdownDrawer, type KpiDrawerKind } from './KpiBreakdownDrawer';
import { formatUsdCompact } from './storeSort';
import {
  OwnerNoBranchesEmpty,
  DealershipSwitcher,
  useOwnerActiveBranch,
} from '@/features/owner-portfolio/branch';

type TabId = 'stores' | 'risks' | 'trends';
type RangeKey = '90d' | '6m' | '12m';

const TABS: { id: TabId; label: string }[] = [
  { id: 'stores', label: 'All Stores Snapshot' },
  { id: 'risks', label: 'Biggest Risks This Week' },
  { id: 'trends', label: 'Portfolio Trend' },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

function OverviewSkeleton() {
  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className="mb-2 h-3 w-40 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="mb-6 h-8 w-72 animate-pulse rounded bg-[color:var(--s3)]" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-[108px] animate-pulse rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]"
          />
        ))}
      </div>
      <div className="mt-4 h-11 animate-pulse rounded-xl bg-[color:var(--s3)]" />
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-[220px] animate-pulse rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]"
          />
        ))}
      </div>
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

  if (branchesLoading) return <OverviewSkeleton />;

  if (!hasBranches) {
    return <OwnerNoBranchesEmpty />;
  }

  if (overview.isLoading) return <OverviewSkeleton />;

  if (overview.error || !data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <p className={A_BODY}>
          Could not load Portfolio Overview. Refresh once — if it stays blank, the API is still
          failing.
        </p>
      </div>
    );
  }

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
        onOpenKpi={setKpiDrawer}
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
  onOpenKpi: (k: KpiDrawerKind) => void;
  kpiDrawer: KpiDrawerKind;
}) {
  const worst = useMemo(
    () =>
      [...data.stores]
        .filter((s) => !s.data_insufficient)
        .sort((a, b) => a.health_score - b.health_score)[0],
    [data.stores],
  );

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <header className="flex w-full min-w-0 items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Owner · {branchScoped ? 'Branch Overview' : 'Portfolio Overview'}
          </p>
          <h1 className="text-[28px] font-bold leading-[1.06] tracking-[-0.04em] text-[color:var(--t1)]">
            Good {greeting()},{' '}
            <span className="font-normal text-[color:var(--t2)]">
              {branchScoped && data.stores[0]
                ? data.stores[0].dealership_name
                : data.group_name}
            </span>
          </h1>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">
            {data.stores.length} store{data.stores.length !== 1 ? 's' : ''}
            {branchScoped ? ' · scoped to selected branch' : null}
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
                · <span className="font-semibold text-[color:var(--g)]">Nothing on fire</span>
              </>
            )}
            {worst && !branchScoped ? (
              <>
                {' '}
                · Weakest:{' '}
                <span className="font-medium text-[color:var(--t1)]">{worst.dealership_name}</span> (
                {worst.health_score})
              </>
            ) : null}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <DealershipSwitcher
            placement="header"
            className="w-[min(100%,14.5rem)] min-w-[11rem]"
          />
          <Button variant="outline" className="rounded-xl" asChild>
            <Link href="/owner/managers">
              <UserPlus className="mr-1.5 size-3.5" aria-hidden />
              Invite manager
            </Link>
          </Button>
        </div>
      </header>

      <ViewMotion>
        <section aria-label="Five-second pulse">
          <p className="mb-2 text-[12px] text-[color:var(--t3)]">
            Click a KPI for the full breakdown
          </p>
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
              headerIcon={Flame}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
              motionDelayMs={0}
              onClick={() => onOpenKpi('on_fire')}
              selected={kpiDrawer === 'on_fire'}
              ariaLabel="Open stores on fire breakdown"
            />
            <WorkspaceKpiStatisticCard
              title="Open risk $ impact"
              valueDisplay={formatUsdCompact(data.open_risk_impact_usd)}
              comparisonLead=""
              priorDisplay="Estimated this week"
              headerIcon={AlertTriangle}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.amber}
              motionDelayMs={40}
              onClick={() => onOpenKpi('risk_impact')}
              selected={kpiDrawer === 'risk_impact'}
              ariaLabel="Open risk impact breakdown"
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
              headerIcon={Building2}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
              motionDelayMs={80}
              onClick={() => onOpenKpi('rooftops')}
              selected={kpiDrawer === 'rooftops'}
              ariaLabel="Open rooftops profit and loss breakdown"
            />
          </div>
        </section>

        <div
          role="tablist"
          aria-label="Portfolio overview sections"
          className="flex flex-wrap gap-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-1"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors',
                tab === t.id
                  ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="relative z-0 min-h-[320px]">
          {tab === 'stores' ? (
            <StoresSnapshotTab
              stores={data.stores}
              regions={data.regions}
              storeTypes={data.store_types ?? []}
              revenueVsTargetPct={data.revenue_vs_target_pct ?? 0}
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

        <div className="flex items-center gap-4 border-t border-[color:var(--line2)] pt-2">
          <Link
            href="/owner/benchmarking"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
          >
            <TrendingUp className="size-3.5" aria-hidden />
            Full benchmarking
          </Link>
          <p className={A_META}>Open any store for the full branch report.</p>
        </div>
      </ViewMotion>
    </div>
  );
}
