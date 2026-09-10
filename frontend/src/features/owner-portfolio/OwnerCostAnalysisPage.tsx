'use client';

import { useCallback, useEffect } from 'react';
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
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { fetchCostAnalysis } from '@/features/owner-portfolio/api';
import { OwnerPageHeader } from '@/features/owner-portfolio/OwnerPageHeader';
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
  totalMeteredMinutes,
} from '@/features/owner-portfolio/cost-analysis/model';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { cn } from '@/lib/utils';

const SECTION_TABS = [
  { id: 'plan' as const, label: 'Plan' },
  { id: 'trend' as const, label: 'Trend' },
  { id: 'library' as const, label: 'Courses' },
  { id: 'reps' as const, label: 'Reps' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'plan';
}

export function OwnerCostAnalysisPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
  const { activeId } = useOwnerActiveBranch();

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

  if (usage.isLoading && !usage.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading cost analysis" variant="embedded" />
      </div>
    );
  }

  if (usage.error || !usage.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Cost Analysis
          </p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(usage.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  const model = usage.data;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Analytics"
        title="Cost Analysis"
        subtitle={
          model.branchId && model.branchName
            ? `Plan usage and Training Hub consumption for ${model.branchName}.`
            : 'Select a rooftop to see live plan usage and Training Hub consumption.'
        }
      />

      {!model.branchId ? (
        <div className="mt-5">
          <OwnerSelectBranchEmpty tabName="Cost Analysis" />
        </div>
      ) : (
        <>
          <div className="mt-5">
            <PeopleKpiRow
              metrics={[
                {
                  title: 'Minutes used',
                  value: formatMinutes(totalMeteredMinutes(model)),
                  caption: model.periodLabel,
                  icon: Clock3,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                },
                {
                  title: 'Seats',
                  value: `${model.seats.used}/${model.seats.limit}`,
                  caption: `${model.seats.remaining} remaining`,
                  icon: Users,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                },
                {
                  title: 'Courses',
                  value: String(model.courses.used),
                  caption: `${model.publishedCourses} published`,
                  icon: BookOpen,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                },
                {
                  title: 'Sessions',
                  value: String(model.trainingSessions),
                  caption: `${model.avgSessionMinutes}m average`,
                  icon: GraduationCap,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                },
              ]}
            />
          </div>

          <div className="mt-5 border-b border-[color:var(--line2)]">
            <PageSectionTabBar
              tabs={SECTION_TABS}
              active={section}
              onChange={handleSectionChange}
              ariaLabel="Cost analysis sections"
              className="overflow-x-auto"
            />
          </div>

          <div className="mt-5 space-y-4">
            {section === 'plan' ? <PlanUsageTab model={model} /> : null}
            {section === 'trend' ? <ConsumptionTrendTab model={model} /> : null}
            {section === 'library' ? <CourseLibraryTab model={model} /> : null}
            {section === 'reps' ? <RepUsageTab model={model} /> : null}
          </div>
        </>
      )}
    </div>
  );
}
