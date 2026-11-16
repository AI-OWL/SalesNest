'use client';

import { useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, AlertTriangle, BarChart3, BookOpen, Gauge } from 'lucide-react';
import { fetchOwnerDashboard, ownerReportUrl } from '@/features/owner-portfolio/api';
import { getAuthToken } from '@/lib/api/authFetch';
import { buildBenchmarkingModel } from '@/features/owner-portfolio/benchmarking/model';
import { StoreVsStoreTab } from '@/features/owner-portfolio/benchmarking/StoreVsStoreTab';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import type { PeopleKpi } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { OwnerAnalyticsKpiSection } from '@/features/owner-portfolio/OwnerAnalyticsKpiSection';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { OWNER_EMPTY } from '@/features/owner-portfolio/ownerKpiDisplay';
import { cn } from '@/lib/utils';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import {
  computeBenchmarkingKpiTotals,
  type BenchmarkingKpiKind,
} from '@/features/owner-portfolio/benchmarking/benchmarkingKpi';
import { BenchmarkingKpiDrawer } from '@/features/owner-portfolio/benchmarking/BenchmarkingKpiDrawer';

type OwnerBenchmarkingPageProps = {
  embedded?: boolean;
};

export function OwnerBenchmarkingPage({ embedded = false }: OwnerBenchmarkingPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const kpi = useOwnerKpiDrawer<BenchmarkingKpiKind>();
  const { activeId, active } = useOwnerActiveBranch();

  const dash = useQuery({
    queryKey: ['owner-dashboard', activeId ?? 'all'],
    queryFn: async () => {
      const res = await fetchOwnerDashboard();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load portfolio');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const model = useMemo(() => {
    if (!dash.data) return null;
    return buildBenchmarkingModel(dash.data, dash.data.fingerprints);
  }, [dash.data]);

  const scope = useMemo(
    () => ({
      branchId: active?.id ?? null,
      branchName: active?.name ?? null,
    }),
    [active?.id, active?.name],
  );

  useEffect(() => {
    if (!searchParams.get('section')) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete('section');
    router.replace(`?${params.toString()}`, { scroll: false });
  }, [searchParams, router]);

  async function downloadReport() {
    const token = await getAuthToken();
    const res = await fetch(ownerReportUrl(), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'owner-board-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (dash.isError) {
    return (
      <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">
            Could not load Benchmarking
          </p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t1)]">
            {(dash.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) return <OwnerPageLoading label="Loading benchmarking" />;

  const totals = computeBenchmarkingKpiTotals(model, scope);

  const openKpi = (kind: BenchmarkingKpiKind) => {
    kpi.toggle(kind);
  };

  const kpiMetrics: PeopleKpi[] = [
    {
      title: 'Need lift',
      value: String(totals.belowFloor),
      icon: AlertTriangle,
      iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
      onClick: () => openKpi('lagging'),
      selected: kpi.kind === 'lagging',
    },
    {
      title: 'Portfolio avg',
      value: totals.avgReadiness != null ? String(totals.avgReadiness) : OWNER_EMPTY,
      icon: Gauge,
      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
      onClick: () => openKpi('portfolio'),
      selected: kpi.kind === 'portfolio',
    },
    {
      title: 'Behind median',
      value: String(totals.peerBehind),
      icon: BarChart3,
      iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
      onClick: () => openKpi('peers'),
      selected: kpi.kind === 'peers',
    },
    {
      title: 'Playbooks',
      value: String(totals.playbooksSuggested),
      icon: BookOpen,
      iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
      onClick: () => openKpi('playbooks'),
      selected: kpi.kind === 'playbooks',
    },
  ];

  const pageStack = (
    <OwnerPageStack embedded={embedded} kpiSectionLabel={false} kpis={<OwnerAnalyticsKpiSection metrics={kpiMetrics} />}>
      <StoreVsStoreTab model={model} />
    </OwnerPageStack>
  );

  return (
    <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {embedded ? null : (
        <OwnerPageHeader
          eyebrow="Executive Suite"
          title="Benchmarking"
          action={
            <button
              type="button"
              onClick={() => void downloadReport()}
              className={cn(SETTINGS_PRIMARY_BUTTON, 'flex shrink-0 items-center gap-2')}
            >
              <Download className="size-4" aria-hidden />
              Export CSV
            </button>
          }
        />
      )}

      {embedded ? pageStack : <ViewMotion>{pageStack}</ViewMotion>}

      <BenchmarkingKpiDrawer kind={kpi.kind} model={model} scope={scope} onClose={kpi.clear} />
    </div>
  );
}