'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, AlertTriangle, BarChart3, BookOpen, Gauge } from 'lucide-react';
import { fetchOwnerDashboard, ownerReportUrl } from '@/features/owner-portfolio/api';
import { getAuthToken } from '@/lib/api/authFetch';
import { buildBenchmarkingModel } from '@/features/owner-portfolio/benchmarking/model';
import { StoreVsStoreTab } from '@/features/owner-portfolio/benchmarking/StoreVsStoreTab';
import { PeerBenchmarkTab } from '@/features/owner-portfolio/benchmarking/PeerBenchmarkTab';
import { BestPracticePlaybooksTab } from '@/features/owner-portfolio/benchmarking/BestPracticePlaybooksTab';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { OWNER_EMPTY } from '@/features/owner-portfolio/ownerKpiDisplay';
import { cn } from '@/lib/utils';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoadingShell } from '@/features/owner-portfolio/OwnerPageLoading';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import {
  computeBenchmarkingKpiTotals,
  type BenchmarkingKpiKind,
} from '@/features/owner-portfolio/benchmarking/benchmarkingKpi';
import { BenchmarkingKpiDrawer } from '@/features/owner-portfolio/benchmarking/BenchmarkingKpiDrawer';

const SECTION_TABS = [
  { id: 'stores' as const, label: 'Store vs Store' },
  { id: 'peers' as const, label: 'Peer Benchmark' },
  { id: 'playbooks' as const, label: 'Best Practice Playbooks' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'stores';
}

type OwnerBenchmarkingPageProps = {
  embedded?: boolean;
};

export function OwnerBenchmarkingPage({ embedded = false }: OwnerBenchmarkingPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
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
    const param = searchParams.get('section');
    if (!param) return;
    const parsed = parseSection(param);
    if (param !== parsed) {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', parsed);
      router.replace(`?${params.toString()}`, { scroll: false });
    }
  }, [searchParams, router]);

  const handleSectionChange = useCallback(
    (next: SectionId) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', next);
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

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
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(dash.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) {
    return (
      <OwnerPageLoadingShell
        embedded={embedded}
        eyebrow="Executive Suite"
        title="Benchmarking"
        subtitle="Loading store comparisons…"
      />
    );
  }

  const totals = computeBenchmarkingKpiTotals(model, scope);

  const openKpi = (kind: BenchmarkingKpiKind) => {
    kpi.toggle(kind);
  };

  const laggingCaptionParts = [
    totals.gathering > 0 ? `${totals.gathering} gathering` : null,
    totals.amberStores > 0 ? `${totals.amberStores} watch band` : null,
    totals.worstReadiness != null ? `low ${totals.worstReadiness}` : null,
  ].filter(Boolean);

  const portfolioCaptionParts = [
    totals.readinessSpread != null ? `${totals.readinessSpread} pt spread` : null,
    totals.redStores > 0 ? `${totals.redStores} under 40` : null,
    model.peerCohortKpiCaption,
  ].filter(Boolean);

  const peerCaptionParts = [
    totals.peerAhead > 0 ? `${totals.peerAhead} ahead` : null,
    totals.peerMetricsLive > 0
      ? `${totals.peerMetricsLive} gauges live`
      : model.peerCohortKpiCaption,
    active?.name && totals.activeStoreReadiness != null
      ? `${active.name} ${totals.activeStoreReadiness}`
      : null,
  ].filter(Boolean);

  const playbookCaptionParts = [
    totals.playbookTargetStores > 0 ? `${totals.playbookTargetStores} target stores` : null,
    totals.playbooksMeasured > 0 ? `${totals.playbooksMeasured} measured` : null,
    totals.playbooksTotal > totals.playbooksSuggested
      ? `${totals.playbooksTotal - totals.playbooksSuggested} in flight`
      : null,
  ].filter(Boolean);

  return (
    <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {embedded ? null : (
        <OwnerPageHeader
          eyebrow="Executive Suite"
          title="Benchmarking"
        subtitle={
          active?.name
            ? `Compare ${active.name} to ${model.groupName} and copy what top stores do.`
            : `Compare stores and borrow what top performers do in ${model.groupName}.`
        }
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

      <ViewMotion>
        <OwnerPageStack
          tabBarClassName="border-0"
          kpis={
            <PeopleKpiRow
              singleRow
              metrics={[
                {
                  title: 'Need lift',
                  value: String(totals.belowFloor),
                  caption:
                    totals.belowFloor === 0 && totals.gathering === 0
                      ? 'All stores above 40 floor'
                      : laggingCaptionParts.join(' · ') || 'Below readiness floor',
                  icon: AlertTriangle,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
                  onClick: () => openKpi('lagging'),
                  selected: kpi.kind === 'lagging',
                },
                {
                  title: 'Portfolio avg',
                  value: totals.avgReadiness != null ? String(totals.avgReadiness) : OWNER_EMPTY,
                  caption:
                    totals.avgReadiness == null
                      ? 'Scores appear after LMS attempts'
                      : portfolioCaptionParts.join(' · ') || `${totals.storeCount} rooftops`,
                  icon: Gauge,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                  onClick: () => openKpi('portfolio'),
                  selected: kpi.kind === 'portfolio',
                },
                {
                  title: 'Behind median',
                  value: String(totals.peerBehind),
                  caption:
                    peerCaptionParts.join(' · ') ||
                    (active?.name ? 'Peer gauges for this branch' : 'Pick a branch for store view'),
                  icon: BarChart3,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                  onClick: () => openKpi('peers'),
                  selected: kpi.kind === 'peers',
                },
                {
                  title: 'Playbooks',
                  value: String(totals.playbooksSuggested),
                  caption:
                    totals.playbooksSuggested === 0
                      ? 'Appear when a store leads the group'
                      : playbookCaptionParts.join(' · ') || 'Suggested copies',
                  icon: BookOpen,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                  onClick: () => openKpi('playbooks'),
                  selected: kpi.kind === 'playbooks',
                },
              ]}
            />
          }
          tabs={
            <PageSectionTabBar
              tabs={SECTION_TABS}
              active={section}
              onChange={handleSectionChange}
              ariaLabel="Benchmarking sections"
              className="overflow-x-auto"
            />
          }
        >
          {section === 'stores' ? <StoreVsStoreTab model={model} /> : null}
          {section === 'peers' ? <PeerBenchmarkTab model={model} /> : null}
          {section === 'playbooks' ? <BestPracticePlaybooksTab model={model} /> : null}
        </OwnerPageStack>
      </ViewMotion>

      <BenchmarkingKpiDrawer
        kind={kpi.kind}
        model={model}
        scope={scope}
        onClose={kpi.clear}
      />
    </div>
  );
}
