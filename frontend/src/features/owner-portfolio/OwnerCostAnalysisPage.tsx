'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BookOpen, Clock3, GraduationCap, Users } from 'lucide-react';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { fetchCostAnalysis } from '@/features/owner-portfolio/api';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import { useOwnerKpiDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  OwnerSelectBranchEmpty,
  useOwnerActiveBranch,
} from '@/features/owner-portfolio/branch';
import { ConsumptionTrendTab } from '@/features/owner-portfolio/cost-analysis/ConsumptionTrendTab';
import { CourseLibraryTab } from '@/features/owner-portfolio/cost-analysis/CourseLibraryTab';
import { PlanUsageTab } from '@/features/owner-portfolio/cost-analysis/PlanUsageTab';
import { RepUsageTab } from '@/features/owner-portfolio/cost-analysis/RepUsageTab';
import {
  formatMinutes,
  minutesKpiCaption,
} from '@/features/owner-portfolio/cost-analysis/model';
import {
  computeCostAnalysisKpiTotals,
  type CostAnalysisKpiKind,
} from '@/features/owner-portfolio/cost-analysis/costAnalysisKpi';
import { CostAnalysisKpiDrawer } from '@/features/owner-portfolio/cost-analysis/CostAnalysisKpiDrawer';
import {
  CostAnalysisReportDrawer,
  type CostAnalysisSelection,
} from '@/features/owner-portfolio/cost-analysis/CostAnalysisReportDrawer';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { OwnerPageLoadingShell } from '@/features/owner-portfolio/OwnerPageLoading';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import { cn } from '@/lib/utils';

const SECTION_TABS = [
  { id: 'plan' as const, label: 'Plan' },
  { id: 'trend' as const, label: 'Trend' },
  { id: 'library' as const, label: 'Training' },
  { id: 'reps' as const, label: 'Reps' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'plan';
}

type OwnerCostAnalysisPageProps = {
  embedded?: boolean;
};

export function OwnerCostAnalysisPage({ embedded = false }: OwnerCostAnalysisPageProps = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
  const { activeId } = useOwnerActiveBranch();
  const kpi = useOwnerKpiDrawer<CostAnalysisKpiKind>();
  const [selection, setSelection] = useState<CostAnalysisSelection | null>(null);

  const usage = useQuery({
    queryKey: ['owner-cost-analysis', activeId ?? 'none'],
    queryFn: async () => {
      const res = await fetchCostAnalysis();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load cost analysis');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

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

  const model = usage.data;

  const totals = useMemo(
    () => (model ? computeCostAnalysisKpiTotals(model) : null),
    [model],
  );

  if ((usage.isPending || usage.isFetching) && !model) {
    return (
      <OwnerPageLoadingShell
        embedded={embedded}
        eyebrow="Executive Suite"
        title="Cost analysis"
        subtitle="Loading plan usage…"
      />
    );
  }

  if (usage.error) {
    return (
      <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">
            Could not load Cost Analysis
          </p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(usage.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model || !totals) {
    return (
      <OwnerPageLoadingShell
        embedded={embedded}
        eyebrow="Executive Suite"
        title="Cost analysis"
        subtitle="Loading plan usage…"
      />
    );
  }

  const openKpi = (kind: CostAnalysisKpiKind) => kpi.toggle(kind);

  const minutesCaptionParts = [
    minutesKpiCaption(model),
    totals.minutesRemaining != null ? `${formatMinutes(totals.minutesRemaining)} still available` : null,
  ].filter(Boolean);

  const seatsCaptionParts = [
    totals.seatsPct != null ? `${totals.seatsPct}% of your plan` : null,
    totals.seatsRemaining > 0
      ? `${totals.seatsRemaining} seat${totals.seatsRemaining === 1 ? '' : 's'} open`
      : 'No seats left',
    totals.pendingInvites > 0 ? `${totals.pendingInvites} invite${totals.pendingInvites === 1 ? '' : 's'} out` : null,
  ].filter(Boolean);

  const coursesCaptionParts = [
    totals.publishedCourses > 0 ? `${totals.publishedCourses} live` : null,
    totals.lowCompletionCourses > 0
      ? `${totals.lowCompletionCourses} need attention`
      : totals.draftCourses > 0
        ? `${totals.draftCourses} in draft`
        : null,
  ].filter(Boolean);

  const sessionsCaptionParts = [
    totals.trainingSessions > 0 ? `${totals.avgSessionMinutes} min average` : null,
    totals.activeLearners > 0
      ? `${totals.activeLearners} rep${totals.activeLearners === 1 ? '' : 's'} active`
      : null,
  ].filter(Boolean);

  return (
    <div className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      {embedded ? null : (
        <OwnerPageHeader
          eyebrow="Analytics"
          title="Cost Analysis"
          subtitle={
            model.branchId && model.branchName
              ? `Plan usage and Training Hub consumption for ${model.branchName}.`
              : 'Select a rooftop to see live plan usage and Training Hub consumption.'
          }
        />
      )}

      {!model.branchId ? (
        <div className="mt-5">
          <OwnerSelectBranchEmpty tabName="Cost Analysis" />
        </div>
      ) : (
        <>
          <ViewMotion>
            <OwnerPageStack
              tabBarClassName="border-0"
              kpis={
                <PeopleKpiRow
                  singleRow
                  metrics={[
                    {
                      title: 'Minutes used',
                      value: formatMinutes(totals.minutesUsed),
                      caption: minutesCaptionParts.join(' · '),
                      icon: Clock3,
                      iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                      onClick: () => openKpi('minutes'),
                      selected: kpi.kind === 'minutes',
                    },
                    {
                      title: 'Seats',
                      value: `${totals.seatsUsed}/${totals.seatsLimit}`,
                      caption: seatsCaptionParts.join(' · '),
                      icon: Users,
                      iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                      onClick: () => openKpi('seats'),
                      selected: kpi.kind === 'seats',
                    },
                    {
                      title: 'Courses',
                      value: String(totals.coursesUsed),
                      caption: coursesCaptionParts.join(' · ') || `${model.enrollments} enrollments`,
                      icon: BookOpen,
                      iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                      onClick: () => openKpi('courses'),
                      selected: kpi.kind === 'courses',
                    },
                    {
                      title: 'Sessions',
                      value: String(totals.trainingSessions),
                      caption: sessionsCaptionParts.join(' · '),
                      icon: GraduationCap,
                      iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                      onClick: () => openKpi('sessions'),
                      selected: kpi.kind === 'sessions',
                    },
                  ]}
                />
              }
              tabs={
                <PageSectionTabBar
                  tabs={SECTION_TABS}
                  active={section}
                  onChange={handleSectionChange}
                  ariaLabel="Cost analysis sections"
                  className="overflow-x-auto"
                />
              }
            >
              {section === 'plan' ? (
                <PlanUsageTab model={model} onSelect={setSelection} />
              ) : null}
              {section === 'trend' ? <ConsumptionTrendTab model={model} /> : null}
              {section === 'library' ? (
                <CourseLibraryTab model={model} onSelect={setSelection} />
              ) : null}
              {section === 'reps' ? <RepUsageTab model={model} onSelect={setSelection} /> : null}
            </OwnerPageStack>
          </ViewMotion>

          <CostAnalysisKpiDrawer kind={kpi.kind} model={model} onClose={kpi.clear} />
          <CostAnalysisReportDrawer
            selection={selection}
            model={model}
            onClose={() => setSelection(null)}
          />
        </>
      )}
    </div>
  );
}
