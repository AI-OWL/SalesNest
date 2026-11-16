'use client';

import { useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchPeopleReadiness } from '@/features/owner-portfolio/api';
import { mapPeopleReadiness } from '@/features/owner-portfolio/people-readiness/model';
import { RepReadinessDistributionTab } from '@/features/owner-portfolio/people-readiness/RepReadinessDistributionTab';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import type { PeopleKpi } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { OwnerAnalyticsKpiSection } from '@/features/owner-portfolio/OwnerAnalyticsKpiSection';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { OWNER_KPI_ZERO_PCT } from '@/features/owner-portfolio/ownerKpiDisplay';
import { cn } from '@/lib/utils';
import { AlertTriangle, Layers, ShieldCheck, Users } from 'lucide-react';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import {
  computePeopleReadinessKpiTotals,
  type PeopleReadinessKpiKind,
} from '@/features/owner-portfolio/people-readiness/peopleReadinessKpi';
import { PeopleReadinessKpiDrawer } from '@/features/owner-portfolio/people-readiness/PeopleReadinessKpiDrawer';

type OwnerPeopleReadinessPageProps = {
  /** Render inside `/owner/analytics` without duplicate page chrome. */
  embedded?: boolean;
};

export function OwnerPeopleReadinessPage({ embedded = false }: OwnerPeopleReadinessPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const kpi = useOwnerKpiDrawer<PeopleReadinessKpiKind>();
  const { activeId } = useOwnerActiveBranch();

  const people = useQuery({
    queryKey: ['owner-people-readiness', activeId ?? 'all'],
    queryFn: async () => {
      const res = await fetchPeopleReadiness();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load people & readiness');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const model = useMemo(() => {
    if (!people.data) return null;
    return mapPeopleReadiness(people.data);
  }, [people.data]);

  /** Legacy `?section=` URLs — single-page view only. */
  useEffect(() => {
    if (!searchParams.get('section')) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete('section');
    router.replace(`?${params.toString()}`, { scroll: false });
  }, [searchParams, router]);

  if (people.isError) {
    return (
      <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">Could not load People & Readiness</p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t1)]">
            {(people.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) return <OwnerPageLoading label="Loading people readiness" />;

  const totals = computePeopleReadinessKpiTotals(model);

  const openKpi = (kind: PeopleReadinessKpiKind) => {
    kpi.toggle(kind);
  };

  const kpiMetrics: PeopleKpi[] = [
    {
      title: 'Floor ready',
      value: totals.mix.total === 0 ? OWNER_KPI_ZERO_PCT : `${totals.greenPct}%`,
      icon: ShieldCheck,
      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
      onClick: () => openKpi('ready'),
      selected: kpi.kind === 'ready',
    },
    {
      title: 'Watch',
      value: String(totals.mix.yellow),
      icon: Users,
      iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
      onClick: () => openKpi('watch'),
      selected: kpi.kind === 'watch',
    },
    {
      title: 'At risk',
      value: String(totals.mix.red),
      icon: AlertTriangle,
      iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
      onClick: () => openKpi('at_risk'),
      selected: kpi.kind === 'at_risk',
    },
    {
      title: 'Bench pressure',
      value: String(totals.benchExposureStores),
      icon: Layers,
      iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
      onClick: () => openKpi('bench'),
      selected: kpi.kind === 'bench',
    },
  ];

  const pageStack = (
    <OwnerPageStack
      embedded={embedded}
      kpiSectionLabel={false}
      kpis={<OwnerAnalyticsKpiSection metrics={kpiMetrics} />}
    >
      <RepReadinessDistributionTab model={model} />
    </OwnerPageStack>
  );

  return (
    <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {embedded ? null : (
        <OwnerPageHeader
          eyebrow="Executive Suite"
          title="People Readiness"
          branchSwitcher
        />
      )}

      {embedded ? pageStack : <ViewMotion>{pageStack}</ViewMotion>}

      <PeopleReadinessKpiDrawer kind={kpi.kind} model={model} onClose={kpi.clear} />
    </div>
  );
}