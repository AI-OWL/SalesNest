'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Eye, Flame } from 'lucide-react';
import {
  fetchPortfolioOverview,
  type PortfolioOverview as OverviewData,
} from '@/features/owner-portfolio/api';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { A_BODY, ViewMotion } from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { cn } from '@/lib/utils';
import { StoresSnapshotTab } from './StoresSnapshotTab';
import { BiggestRisksTab } from './BiggestRisksTab';
import { PortfolioTrendTab } from './PortfolioTrendTab';
import { StoreReportDialog } from './StoreReportDialog';
import { KpiBreakdownDrawer, type KpiDrawerKind } from './KpiBreakdownDrawer';
import {
  computePortfolioHealthTotals,
  type PortfolioKpiKind,
} from './portfolioHealthKpi';
import { formatAsOf } from './storeSort';
import { OwnerNoBranchesEmpty, useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
type TabId = 'stores' | 'risks' | 'trends';
type RangeKey = '90d' | '6m' | '12m';

const TABS: { id: TabId; label: string }[] = [
  { id: 'stores', label: 'Snapshot' },
  { id: 'risks', label: 'Risks' },
  { id: 'trends', label: 'Trends' },
];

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
  const { activeId, hasBranches } = useOwnerActiveBranch();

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

  const openKpi = (kind: PortfolioKpiKind) => {
    setKpiDrawer(kind);
  };

  if (!hasBranches) {
    return <OwnerNoBranchesEmpty />;
  }

  if ((overview.isPending || overview.isFetching) && !data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <OwnerPageHeader
          eyebrow="Executive Suite"
          title="Portfolio Health"
          subtitle="Loading health snapshot…"
        />
        <PeopleKpiRow
          loading
          metrics={[
            {
              title: 'On fire',
              value: '—',
              caption: 'Health under 50',
              icon: Flame,
              iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            },
            {
              title: 'On watch',
              value: '—',
              caption: 'Yellow band',
              icon: Eye,
              iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
            },
            {
              title: 'Open risks',
              value: '—',
              caption: 'Needs action',
              icon: AlertTriangle,
              iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            },
          ]}
        />
      </div>
    );
  }

  if ((overview.error || !data) && !overview.isFetching) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <p className={A_BODY}>
          Could not load Portfolio Overview. Refresh once. If it stays blank, the API is still
          failing.
        </p>
      </div>
    );
  }

  if (!data) return null;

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
        counts={{
          onFire: data.on_fire_count,
          watch: data.watch_count,
          healthy: data.healthy_count,
        }}
        onClose={() => setKpiDrawer(null)}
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
  onOpenKpi: (k: PortfolioKpiKind) => void;
  kpiDrawer: KpiDrawerKind;
}) {
  const healthTotals = useMemo(
    () =>
      computePortfolioHealthTotals(data.stores, data.risks, {
        onFire: data.on_fire_count,
        watch: data.watch_count,
        healthy: data.healthy_count,
      }),
    [data],
  );

  const openRiskCount = healthTotals.openRisks;

  const weakestName = useMemo(() => {
    const worst = [...data.stores]
      .filter((s) => !s.data_insufficient)
      .sort((a, b) => a.health_score - b.health_score)[0];
    return worst && !branchScoped ? worst.dealership_name : null;
  }, [data.stores, branchScoped]);

  const subtitle =
    branchScoped && data.stores[0]
      ? `Health snapshot for ${data.stores[0].dealership_name}.`
      : weakestName
        ? `Health snapshot for ${data.group_name}. Weakest rooftop: ${weakestName}.`
        : `Health snapshot for ${data.group_name}.`;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow={branchScoped ? 'Branch' : 'Executive Suite'}
        title="Portfolio Health"
        subtitle={subtitle}
      />

      <ViewMotion>
        <OwnerPageStack
          tabBarClassName="border-0"
          kpis={
            <PeopleKpiRow
              singleRow
              metrics={[
                {
                  title: 'On fire',
                  value: String(data.on_fire_count),
                  caption: data.on_fire_count === 0 ? 'None under 50' : 'Health under 50',
                  icon: Flame,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
                  onClick: () => onOpenKpi('on_fire'),
                  selected: kpiDrawer === 'on_fire',
                },
                {
                  title: 'On watch',
                  value: String(data.watch_count),
                  caption: data.watch_count > 0 ? 'Yellow band' : 'All clear',
                  icon: Eye,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                  onClick: () => onOpenKpi('watch'),
                  selected: kpiDrawer === 'watch',
                },
                {
                  title: 'Open risks',
                  value: String(openRiskCount),
                  caption: openRiskCount > 0 ? 'Needs action' : 'Clear',
                  icon: AlertTriangle,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
                  onClick: () => onOpenKpi('risk_impact'),
                  selected: kpiDrawer === 'risk_impact',
                },
              ]}
            />
          }
          tabs={
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <PageSectionTabBar
                tabs={TABS}
                active={tab}
                onChange={setTab}
                ariaLabel="Portfolio overview sections"
                className="overflow-x-auto"
              />
              <p className="shrink-0 pb-2.5 text-sn-xs font-medium tabular-nums text-[color:var(--t2)]">
                {formatAsOf(data.as_of)}
              </p>
            </div>
          }
        >
          <>
        <div role="tabpanel" className="relative z-0 min-h-[320px]">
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
          </>
        </OwnerPageStack>
      </ViewMotion>
    </div>
  );
}
