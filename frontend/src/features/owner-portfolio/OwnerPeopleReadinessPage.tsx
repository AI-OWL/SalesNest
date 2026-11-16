'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchPeopleReadiness } from '@/features/owner-portfolio/api';
import { mapPeopleReadiness } from '@/features/owner-portfolio/people-readiness/model';
import { RepReadinessDistributionTab } from '@/features/owner-portfolio/people-readiness/RepReadinessDistributionTab';
import { BenchStrengthTab } from '@/features/owner-portfolio/people-readiness/BenchStrengthTab';
import { NewHireRampTrackerTab } from '@/features/owner-portfolio/people-readiness/NewHireRampTrackerTab';
import { TurnoverRiskTab } from '@/features/owner-portfolio/people-readiness/TurnoverRiskTab';
import { ConfidenceCompetenceGapTab } from '@/features/owner-portfolio/people-readiness/ConfidenceCompetenceGapTab';
import { PerformanceTrendsTab } from '@/features/owner-portfolio/people-readiness/PerformanceTrendsTab';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { OWNER_KPI_ZERO_PCT } from '@/features/owner-portfolio/ownerKpiDisplay';
import { cn } from '@/lib/utils';
import { AlertTriangle, Layers, ShieldCheck, Users } from 'lucide-react';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoadingShell } from '@/features/owner-portfolio/OwnerPageLoading';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import {
  computePeopleReadinessKpiTotals,
  type PeopleReadinessKpiKind,
} from '@/features/owner-portfolio/people-readiness/peopleReadinessKpi';
import { PeopleReadinessKpiDrawer } from '@/features/owner-portfolio/people-readiness/PeopleReadinessKpiDrawer';

const SECTION_TABS = [
  { id: 'distribution' as const, label: 'Rep Readiness' },
  { id: 'bench' as const, label: 'Bench Strength' },
  { id: 'ramp' as const, label: 'New Hire Ramp' },
  { id: 'turnover' as const, label: 'Turnover Risk' },
  { id: 'confidence' as const, label: 'Confidence Gap' },
  { id: 'performance' as const, label: 'Performance Trends' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'distribution';
}

type OwnerPeopleReadinessPageProps = {
  /** Render inside `/owner/analytics` without duplicate page chrome. */
  embedded?: boolean;
};

export function OwnerPeopleReadinessPage({ embedded = false }: OwnerPeopleReadinessPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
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

  if (people.isError) {
    return (
      <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">Could not load People & Readiness</p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(people.error as Error)?.message ?? 'Please try again.'}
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
        title="People Readiness"
        subtitle="Loading roster health…"
      />
    );
  }

  const branchName = model.activeBranch?.name ?? null;
  const totals = computePeopleReadinessKpiTotals(model);

  const openKpi = (kind: PeopleReadinessKpiKind) => {
    kpi.toggle(kind);
  };

  const readyCaptionParts = [
    totals.mix.green > 0 ? `${totals.mix.green} of ${totals.mix.total} reps` : null,
    totals.avgQuizGreen != null ? `avg quiz ${totals.avgQuizGreen}` : null,
    totals.greenNoWeakObjections > 0
      ? `${totals.greenNoWeakObjections} clean on objections`
      : null,
  ].filter(Boolean);

  const watchCaptionParts = [
    totals.yellowNoQuiz > 0 ? `${totals.yellowNoQuiz} no quiz yet` : null,
    totals.confidenceFlagged > 0 ? `${totals.confidenceFlagged} confidence gap` : null,
    totals.mix.yellow > 0 ? `${totals.yellowPct}% of roster` : null,
  ].filter(Boolean);

  const riskCaptionParts = [
    totals.redWeakObjections > 0 ? `${totals.redWeakObjections} weak objections` : null,
    totals.redLowestQuiz != null ? `low quiz ${totals.redLowestQuiz}` : null,
    totals.turnoverElevated > 0 ? `${totals.turnoverElevated} turnover watch` : null,
  ].filter(Boolean);

  const benchCaptionParts = [
    totals.benchCritical > 0 ? `${totals.benchCritical} critical` : null,
    totals.keyRepsAtRisk > 0 ? `${totals.keyRepsAtRisk} key at risk` : null,
    totals.rampBehind > 0 ? `${totals.rampBehind} ramp behind` : null,
  ].filter(Boolean);

  return (
    <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {embedded ? null : (
        <OwnerPageHeader
          eyebrow="Executive Suite"
          title="People Readiness"
          subtitle={
            branchName
              ? `Ready, watch, and at-risk reps at ${branchName}.`
              : `Portfolio roster mix for ${model.groupName}. Pick a branch in the header to zoom one rooftop.`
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
                  title: 'Floor ready',
                  value: totals.mix.total === 0 ? OWNER_KPI_ZERO_PCT : `${totals.greenPct}%`,
                  caption:
                    totals.mix.total === 0
                      ? branchName ? 'No LMS reps yet' : 'Select a branch or add learners'
                      : readyCaptionParts.join(' · ') || 'All green reps on track',
                  icon: ShieldCheck,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                  onClick: () => openKpi('ready'),
                  selected: kpi.kind === 'ready',
                },
                {
                  title: 'Watch',
                  value: String(totals.mix.yellow),
                  caption:
                    totals.mix.yellow === 0
                      ? 'No one on the watch list'
                      : watchCaptionParts.join(' · ') || 'Coach this week',
                  icon: Users,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                  onClick: () => openKpi('watch'),
                  selected: kpi.kind === 'watch',
                },
                {
                  title: 'At risk',
                  value: String(totals.mix.red),
                  caption:
                    totals.mix.red === 0
                      ? 'No red reps right now'
                      : riskCaptionParts.join(' · ') || 'Coach before solo floor time',
                  icon: AlertTriangle,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
                  onClick: () => openKpi('at_risk'),
                  selected: kpi.kind === 'at_risk',
                },
                {
                  title: 'Bench pressure',
                  value: String(totals.benchExposureStores),
                  caption:
                    totals.benchExposureStores === 0 && totals.rampBehind === 0
                      ? 'Coverage looks stable'
                      : benchCaptionParts.join(' · ') || 'Thin backup or slow ramp',
                  icon: Layers,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                  onClick: () => openKpi('bench'),
                  selected: kpi.kind === 'bench',
                },
              ]}
            />
          }
          tabs={
            <PageSectionTabBar
              tabs={SECTION_TABS}
              active={section}
              onChange={handleSectionChange}
              ariaLabel="People and readiness sections"
              className="overflow-x-auto"
            />
          }
        >
          {section === 'distribution' ? <RepReadinessDistributionTab model={model} /> : null}
          {section === 'bench' ? <BenchStrengthTab model={model} /> : null}
          {section === 'ramp' ? <NewHireRampTrackerTab model={model} /> : null}
          {section === 'turnover' ? <TurnoverRiskTab model={model} /> : null}
          {section === 'confidence' ? <ConfidenceCompetenceGapTab model={model} /> : null}
          {section === 'performance' ? <PerformanceTrendsTab model={model} /> : null}
        </OwnerPageStack>
      </ViewMotion>

      <PeopleReadinessKpiDrawer
        kind={kpi.kind}
        model={model}
        onClose={kpi.clear}
      />
    </div>
  );
}
