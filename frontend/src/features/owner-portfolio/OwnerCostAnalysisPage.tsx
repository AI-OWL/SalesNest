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
import { fetchCostAnalysis } from '@/features/owner-portfolio/api';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  OwnerKpiBreakdownDrawer,
  useOwnerKpiDrawer,
} from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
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
  totalMeteredMinutes,
  usagePct,
} from '@/features/owner-portfolio/cost-analysis/model';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';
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

export function OwnerCostAnalysisPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
  const { activeId } = useOwnerActiveBranch();
  const kpi = useOwnerKpiDrawer<'minutes' | 'seats' | 'courses' | 'sessions'>();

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

  if ((usage.isPending || usage.isFetching) && !usage.data) return <OwnerPageLoading />;

  if (usage.error) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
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

  if (!usage.data) return <OwnerPageLoading />;

  const model = usage.data;
  const openKpi = (kind: 'minutes' | 'seats' | 'courses' | 'sessions', tab: SectionId) => {
    if (kpi.kind !== kind) handleSectionChange(tab);
    kpi.toggle(kind);
  };
  const minutesUsed = totalMeteredMinutes(model);
  const minutesPct = usagePct(model.minutes.used, model.minutes.limit);
  const seatsPct = usagePct(model.seats.used, model.seats.limit);
  const lowCourses = [...model.courseUsage]
    .sort((a, b) => (a.completionPct ?? 101) - (b.completionPct ?? 101))
    .slice(0, 12);
  const heavyReps = [...model.repUsage].sort((a, b) => b.minutes - a.minutes).slice(0, 12);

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
          <OwnerPageStack
            kpis={
            <PeopleKpiRow
              metrics={[
                {
                  title: 'Minutes used',
                  value: formatMinutes(totalMeteredMinutes(model)),
                  caption: minutesKpiCaption(model),
                  icon: Clock3,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                  onClick: () => openKpi('minutes', 'trend'),
                  selected: kpi.kind === 'minutes',
                },
                {
                  title: 'Seats',
                  value: `${model.seats.used}/${model.seats.limit}`,
                  caption: `${model.seats.remaining} remaining`,
                  icon: Users,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                  onClick: () => openKpi('seats', 'plan'),
                  selected: kpi.kind === 'seats',
                },
                {
                  title: 'Courses',
                  value: String(model.courses.used),
                  caption: `${model.publishedCourses} published`,
                  icon: BookOpen,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                  onClick: () => openKpi('courses', 'library'),
                  selected: kpi.kind === 'courses',
                },
                {
                  title: 'Sessions',
                  value: String(model.trainingSessions),
                  caption: `${model.avgSessionMinutes}m average`,
                  icon: GraduationCap,
                  iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                  onClick: () => openKpi('sessions', 'reps'),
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
            {section === 'plan' ? <PlanUsageTab model={model} /> : null}
            {section === 'trend' ? <ConsumptionTrendTab model={model} /> : null}
            {section === 'library' ? <CourseLibraryTab model={model} /> : null}
            {section === 'reps' ? <RepUsageTab model={model} /> : null}
          </OwnerPageStack>
          <OwnerKpiBreakdownDrawer
            open={kpi.kind != null}
            onClose={kpi.clear}
            value={
              kpi.kind === 'minutes'
                ? formatMinutes(minutesUsed)
                : kpi.kind === 'seats'
                  ? `${model.seats.used}/${model.seats.limit}`
                  : kpi.kind === 'courses'
                    ? String(model.courses.used)
                    : kpi.kind === 'sessions'
                      ? String(model.trainingSessions)
                      : undefined
            }
            title={
              kpi.kind === 'minutes'
                ? 'Minutes used'
                : kpi.kind === 'seats'
                  ? 'Seat consumption'
                  : kpi.kind === 'courses'
                    ? 'Courses with the weakest completion'
                    : 'Heaviest session usage'
            }
            subtitle={model.branchName ?? 'This rooftop'}
            listTitle={
              kpi.kind === 'courses'
                ? 'Weakest completion'
                : kpi.kind === 'sessions'
                  ? 'Heaviest learners'
                  : 'Where minutes go'
            }
            why={
              kpi.kind === 'minutes'
                ? 'Practice, calls, and learning share one allowance.'
                : kpi.kind === 'seats'
                  ? 'Used = members + pending invites; remaining = room before cap.'
                  : kpi.kind === 'courses'
                    ? 'Low completion means paid content is idle. Retire, rewrite, or reassign.'
                    : 'Who used the most session time on this plan.'
            }
            stats={
              kpi.kind === 'minutes'
                ? [
                    {
                      label: 'Plan used',
                      value: minutesPct != null ? `${minutesPct}%` : 'Uncapped',
                    },
                    {
                      label: 'Remaining',
                      value:
                        model.minutes.remaining != null
                          ? formatMinutes(model.minutes.remaining)
                          : '0',
                    },
                    {
                      label: 'Plan limit',
                      value:
                        model.minutes.limit != null ? formatMinutes(model.minutes.limit) : 'Not capped',
                    },
                  ]
                : kpi.kind === 'seats'
                  ? [
                      { label: 'Members', value: String(model.seats.members) },
                      { label: 'Pending invites', value: String(model.seats.pendingInvites) },
                      { label: 'Remaining seats', value: String(model.seats.remaining) },
                    ]
                  : kpi.kind === 'courses'
                    ? [
                        { label: 'Published', value: String(model.publishedCourses) },
                        { label: 'Draft', value: String(model.draftCourses) },
                        { label: 'Enrollments', value: String(model.enrollments) },
                      ]
                    : [
                        { label: 'Sessions', value: String(model.trainingSessions) },
                        { label: 'Avg length', value: `${model.avgSessionMinutes}m` },
                        { label: 'Voice / text', value: `${model.voiceSessions}/${model.textSessions}` },
                      ]
            }
            items={
              kpi.kind === 'minutes'
                ? [
                    {
                      id: 'practice',
                      title: 'Practice minutes',
                      detail: 'Roleplay and pinpointer drills',
                      trailing: formatMinutes(model.practiceMinutes),
                    },
                    {
                      id: 'call',
                      title: 'Call minutes',
                      detail: 'Voice attempts against the allowance',
                      trailing: formatMinutes(model.callMinutes),
                    },
                    {
                      id: 'learning',
                      title: 'Learning minutes',
                      detail: 'Module and quiz time',
                      trailing: formatMinutes(model.learningMinutes),
                    },
                  ]
                : kpi.kind === 'seats'
                  ? [
                      {
                        id: 'remaining',
                        title: 'Seats remaining',
                        detail:
                          seatsPct != null
                            ? `${seatsPct}% of plan limit consumed`
                            : `Plan limit ${model.seats.limit}`,
                        trailing: String(model.seats.remaining),
                      },
                      {
                        id: 'workspace',
                        title: 'Workspace cap',
                        detail: model.seats.workspaceCap != null ? 'Workspace ceiling' : 'No extra workspace cap',
                        trailing:
                          model.seats.workspaceCap != null ? String(model.seats.workspaceCap) : '0',
                      },
                    ]
                  : kpi.kind === 'courses'
                    ? lowCourses.map((c) => ({
                        id: c.id,
                        title: c.title,
                        detail: `${c.status} · ${c.enrollments} enrolled · ${c.completions} completed`,
                        trailing:
                          c.completionPct != null ? `${c.completionPct}%` : 'No completions',
                      }))
                    : heavyReps.map((r) => ({
                        id: r.id,
                        title: r.name,
                        detail: `${r.sessions} sessions · ${r.quizAttempts} quizzes · ${r.callAttempts} calls`,
                        trailing: formatMinutes(r.minutes),
                      }))
            }
            empty="No usage rows for this period."
            footer={
              kpi.kind === 'minutes'
                ? 'If remaining is low, use shorter drills before buying minutes.'
                : kpi.kind === 'seats'
                  ? 'Revoke stale invites before the cap blocks a real hire.'
                  : kpi.kind === 'courses'
                    ? 'Archive or rewrite the lowest-completion courses.'
                    : 'Compare heavy users with People Readiness bands.'
            }
          />
        </>
      )}
    </div>
  );
}
