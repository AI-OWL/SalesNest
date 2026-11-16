'use client';

import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, CheckCircle2, Eye, Flame } from 'lucide-react';
import {
  fetchPortfolioOverview,
  type PortfolioOverview as OverviewData,
} from '@/features/owner-portfolio/api';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
import { OwnerKpiGlanceSection } from '@/features/owner-portfolio/OwnerPageHeader';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { A_BODY, ViewMotion } from '@/components/analytics/analyticsUi';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { StoresSnapshotTab } from './StoresSnapshotTab';
import { StoreReportDialog } from './StoreReportDialog';
import { KpiBreakdownDrawer, type KpiDrawerKind } from './KpiBreakdownDrawer';
import {
  computePortfolioHealthTotals,
  type PortfolioKpiKind,
} from './portfolioHealthKpi';
import { OwnerNoBranchesEmpty, useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { PortfolioHealthHeader } from './PortfolioHealthHeader';
import { PortfolioHealthBanner } from './PortfolioHealthBanner';
import { PortfolioHealthAttentionPanel, pickAttentionStores } from './PortfolioHealthAttentionPanel';
import { PortfolioHealthTrendMini } from './PortfolioHealthTrendMini';

/**
 * Owner landing — answer "is anything on fire?" in under five seconds.
 */
export function PortfolioOverview() {
  const [reportStoreId, setReportStoreId] = useState<string | null>(null);
  const [kpiDrawer, setKpiDrawer] = useState<KpiDrawerKind>(null);
  const { activeId, hasBranches } = useOwnerActiveBranch();

  const overview = useQuery({
    queryKey: ['owner-overview', activeId ?? 'all'],
    enabled: hasBranches,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const res = await fetchPortfolioOverview({
        includeResolved: false,
        trendRange: '90d',
        compareYoy: false,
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
    return <OwnerPageLoading label="Loading portfolio health" />;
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
  onOpenStore,
  onOpenKpi,
  kpiDrawer,
}: {
  data: OverviewData;
  branchScoped: boolean;
  onOpenStore: (id: string) => void;
  onOpenKpi: (k: PortfolioKpiKind) => void;
  kpiDrawer: KpiDrawerKind;
}) {
  const allStoresRef = useRef<HTMLDivElement>(null);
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
  const branchName = branchScoped && data.stores[0] ? data.stores[0].dealership_name : null;

  const weakest = useMemo(() => {
    return [...data.stores]
      .filter((s) => !s.data_insufficient)
      .sort((a, b) => a.health_score - b.health_score)[0] ?? null;
  }, [data.stores]);

  const bannerStore = pickAttentionStores(data.stores, 1)[0] ?? null;

  const avgCaption =
    healthTotals.avgHealth != null
      ? `Across ${healthTotals.rooftops} store${healthTotals.rooftops === 1 ? '' : 's'}`
      : 'Scores appear after enrollments';

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY, 'space-y-5 pb-8')}>
      <PortfolioHealthHeader
        totals={healthTotals}
        groupName={data.group_name}
        branchName={branchName}
        weakestStoreName={!branchScoped ? weakest?.dealership_name : null}
        weakestHealth={weakest?.health_score}
        weakestBand={weakest?.health_band}
      />

      {bannerStore ? (
        <PortfolioHealthBanner store={bannerStore} onOpenStore={onOpenStore} />
      ) : null}

      <ViewMotion>
        <OwnerKpiGlanceSection label="Portfolio at a glance">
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
                icon: openRiskCount > 0 ? AlertTriangle : CheckCircle2,
                iconShell:
                  openRiskCount > 0
                    ? WORKSPACE_KPI_ICON_SHELL.orange
                    : WORKSPACE_KPI_ICON_SHELL.emerald,
                onClick: () => onOpenKpi('risk_impact'),
                selected: kpiDrawer === 'risk_impact',
              },
              {
                title: 'Average health',
                value: healthTotals.avgHealth != null ? String(healthTotals.avgHealth) : '—',
                caption: avgCaption,
                icon: Activity,
                iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
              },
            ]}
          />
        </OwnerKpiGlanceSection>

        <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
          <PortfolioHealthAttentionPanel
            stores={data.stores}
            onOpenStore={onOpenStore}
            onScrollAllStores={() =>
              allStoresRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          />
          <PortfolioHealthTrendMini trends={data.trends} />
        </div>

        <section ref={allStoresRef} className="mt-8 scroll-mt-6 space-y-4" aria-label="All stores">
          <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">All stores</h2>
          <StoresSnapshotTab
            stores={data.stores}
            regions={data.regions}
            storeTypes={data.store_types ?? []}
            asOf={data.as_of}
            onOpenStore={onOpenStore}
            showHealthFilterPills={false}
          />
        </section>
      </ViewMotion>
    </div>
  );
}
