'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type {
  CommandCenterResponse,
  TeamAnalyticsLite,
} from '@/features/hatch-admin/types/commandCenterTypes';
import { useAuthStore } from '@/store/authStore';
import { WorkspaceCourseDesignCards } from '@/components/ui/course-design-cards';
import { KPICards } from '@/components/workspace/KPICards';
import { WorkspacePageHeader } from '@/components/workspace/WorkspacePageHeader';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import { workspaceEmptyStateCopy } from '@/lib/workspace/workspaceOnboardingCta';
import { buildOrgNewHireCourseTitle } from '@/lib/orgNewHireCourseTitle';
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
} from '@/lib/companyDnaQuery';
import { resolveWorkspaceDnaDisplayPct } from '@/lib/companyDna/dnaGuidance';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
import { WorkspaceModuleThroughputSection } from '@/components/workspace/WorkspaceModuleThroughputSection';
import { WorkspaceAttentionPanel } from '@/components/workspace/WorkspaceAttentionPanel';
import { OverviewHeroChart } from '@/components/workspace/OverviewHeroChart';
import { WorkspaceActiveRepsCard, WorkspaceAvgPracticeScoreCard, WorkspaceOpsSection } from '@/components/workspace/ops/WorkspaceOpsSection';
import { FlockOverviewPanel } from '@/components/workspace/ops/FlockOverviewPanel';
import { useFlockOverviewData } from '@/components/workspace/ops/useFlockOverviewData';
import { ScrollPop } from '@/components/ui/scroll-pop';
import { cn } from '@/lib/utils';

import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

function programRoleEyebrow(role: string | undefined | null): string {
  if (role === 'owner') return 'Owner';
  return 'Workspace';
}

export type WorkspaceDashboardProps = {
  dashboard: EnhancedDashboardData;
  displayFirstName: string;
  industryLine?: string | null;
  dateRange: AnalyticsDateRange;
  onDateRangeChange: (range: AnalyticsDateRange) => void;
  rangeDays: number;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  /** When true, shows the header date-range control (computed by the parent from team analytics). */
  showDateRange?: boolean;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  belowLeaderboard?: ReactNode;
  /**
   * When true, hides quick actions, skill radar + activity, and leaderboard so content
   * below the DNA + Pulse row goes straight to `belowLeaderboard` (e.g. program activity log).
   */
  compactToLog?: boolean;
};

export function WorkspaceDashboard({
  dashboard,
  displayFirstName,
  industryLine,
  dateRange,
  onDateRangeChange,
  rangeDays,
  cc,
  teamAnalytics,
  showDateRange = false,
  enrolledProgressReps,
  belowLeaderboard,
}: WorkspaceDashboardProps) {
  const { role } = useAuthStore();
  const flock = useFlockOverviewData();
  const [attentionEmpty, setAttentionEmpty] = useState(false);
  const attentionCardRef = useRef<HTMLDivElement | null>(null);
  const [attentionCardHeight, setAttentionCardHeight] = useState<number | undefined>(undefined);

  useEffect(() => {
    const node = attentionCardRef.current;
    if (!node || attentionEmpty) {
      setAttentionCardHeight(undefined);
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      setAttentionCardHeight(entry.contentRect.height);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [attentionEmpty]);
  const { data: companyDna } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const enrolledCount = Math.max(
    dashboard.team_stats?.total_enrolled ?? 0,
    enrolledProgressReps?.length ?? 0,
    cc.rep_details?.length ?? 0,
  );
  const hasHeatmap = (teamAnalytics?.heatmap?.length ?? 0) > 0;

  const { phase: onboardingPhase, repProgressActionPhase, pendingInviteCount, hasTeam } =
    useWorkspaceOnboardingPhase({
      totalEnrolled: enrolledCount,
      moduleCount: dashboard.course_summary?.module_count,
      hasRepAnalyticsData:
        hasHeatmap || (cc.rep_details?.length ?? 0) > 0 || (enrolledProgressReps?.length ?? 0) > 0,
    });
  const setupCopy = workspaceEmptyStateCopy(onboardingPhase, { pendingInviteCount });

  // Never show the empty invite banner when we already know teammates exist
  // (progress rows, heatmap, roster, or command-center reps).
  const showDataSetupPrompt =
    !hasHeatmap && enrolledCount === 0 && !hasTeam && onboardingPhase === 'invite_team';

  const workspaceContextLine = useMemo(() => {
    const parts: string[] = [];
    const dnaPct = resolveWorkspaceDnaDisplayPct(companyDna);
    if (dnaPct > 0) parts.push(`Company Information ${dnaPct}%`);
    const courseTitle =
      dashboard.course_summary?.title?.trim() ||
      dashboard.new_hire_course_title?.trim() ||
      buildOrgNewHireCourseTitle(dashboard.organization_name || 'client');
    if (courseTitle) parts.push(courseTitle);
    const modules = dashboard.course_summary?.module_count ?? 0;
    if (modules > 0) {
      parts.push(`${modules} training modules published`);
    }
    return parts.length ? parts.join(' · ') : null;
  }, [dashboard, companyDna]);

  return (
    <div className="page-enter flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased">
      <div className="flex min-h-full min-w-0 flex-1 flex-col gap-[14px] overflow-y-auto px-4 pb-12 pt-0 sm:px-7">
        <WorkspacePageHeader
          roleLabel={programRoleEyebrow(role)}
          greeting={greeting}
          displayFirstName={displayFirstName}
          company={dashboard.organization_name}
          industryLine={industryLine}
          contextLine={workspaceContextLine}
          dateRange={dateRange}
          onDateRangeChange={onDateRangeChange}
          showDateRange={showDateRange}
        />

        {showDataSetupPrompt ? (
          <section
            aria-label="Get started"
            className="rounded-2xl border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-6 py-6 sm:px-8 sm:py-7"
          >
            <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              Get started
            </p>
            <h2 className="mt-2 text-[clamp(1.35rem,2.8vw,1.65rem)] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
              {setupCopy.title || workspaceCopy.firstRun.title}
            </h2>
            <div className="mt-5">
              <WorkspaceOnboardingEmptyActions
                phase={onboardingPhase}
                createCourseHref="/library/create?cohort=new_hire&from=workspace"
                assignHref="/library?tab=courses"
                className="[&_a]:inline-flex [&_a]:items-center [&_a]:justify-center [&_a]:gap-2 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-3 [&_a]:text-sn-base"
              />
            </div>
          </section>
        ) : null}

        <motion.div
          className="shrink-0 pb-3"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1], delay: 0.04 }}
        >
          <KPICards
            dateRange={dateRange}
            dashboard={dashboard}
            cc={cc}
            teamAnalytics={teamAnalytics}
            enrolledProgressReps={enrolledProgressReps}
          />
        </motion.div>

        <ScrollPop amount={0.05}>
          <WorkspaceModuleThroughputSection
            dashboard={dashboard}
            cc={cc}
            teamAnalytics={teamAnalytics}
            rangeDays={rangeDays}
            emptyActionPhase={repProgressActionPhase}
          />
        </ScrollPop>

        <motion.section
          aria-label="Recent activity and Flock"
          className="min-w-0 pb-3"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1], delay: 0.08 }}
        >
          <div
            className={cn(
              'grid min-w-0 gap-3 lg:gap-4',
              attentionEmpty ? 'grid-cols-1 items-stretch' : 'grid-cols-1 items-start lg:grid-cols-2',
            )}
          >
            {/* Stays mounted even when empty (just hidden) so its notification poll listener
                keeps running and can flip the layout back once something arrives.
                Natural (unstretched) height here — Flock beside it is capped to match,
                instead of this card stretching to Flock's taller row height and leaving
                blank space below its shorter alert list. */}
            <div
              ref={attentionCardRef}
              className={cn(
                'min-h-[14rem] min-w-0 flex-col',
                attentionEmpty ? 'hidden' : 'flex',
              )}
            >
              <WorkspaceAttentionPanel
                cc={cc}
                dashboard={dashboard}
                teamAnalytics={teamAnalytics}
                onboardingPhase={onboardingPhase}
                enrolledProgressReps={enrolledProgressReps}
                dateRange={dateRange}
                className="h-auto min-h-0"
                onEmptyStateChange={setAttentionEmpty}
              />
            </div>
            <div
              className="flex min-h-[14rem] min-w-0 flex-1 flex-col overflow-hidden transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={!attentionEmpty && attentionCardHeight ? { height: attentionCardHeight } : undefined}
            >
              <FlockOverviewPanel
                drops={flock.drops}
                news={flock.news}
                mentionDrops={flock.mentionDrops}
                mentionNotifications={flock.mentionNotifications}
                loading={flock.loading}
                className="h-full min-h-0 flex-1"
              />
            </div>
          </div>
        </motion.section>

        <ScrollPop className="w-full min-w-0 shrink-0 pb-3">
          <OverviewHeroChart />
        </ScrollPop>

        <ScrollPop className="min-w-0 pb-3">
          <section
            aria-label="Key Metrics and Average Practice Score"
            className="grid min-w-0 grid-cols-1 items-stretch gap-3 lg:grid-cols-2 lg:gap-4"
          >
            <div className="flex h-full min-h-[22rem] min-w-0 flex-1 flex-col">
              <WorkspaceActiveRepsCard
                dateRange={dateRange}
                dashboard={dashboard}
                cc={cc}
                teamAnalytics={teamAnalytics}
                enrolledProgressReps={enrolledProgressReps}
                className="h-full min-h-0 flex-1"
              />
            </div>
            <div className="flex h-full min-h-[22rem] min-w-0 flex-1 flex-col">
              <WorkspaceAvgPracticeScoreCard
                dateRange={dateRange}
                dashboard={dashboard}
                cc={cc}
                teamAnalytics={teamAnalytics}
                enrolledProgressReps={enrolledProgressReps}
                className="h-full min-h-0 flex-1"
              />
            </div>
          </section>
        </ScrollPop>

        <ScrollPop amount={0.05}>
          <WorkspaceOpsSection
            dateRange={dateRange}
            dashboard={dashboard}
            cc={cc}
            teamAnalytics={teamAnalytics}
            enrolledProgressReps={enrolledProgressReps}
          />
        </ScrollPop>

        <ScrollPop className="min-w-0 shrink-0" amount={0.05}>
          <WorkspaceCourseDesignCards
            dashboard={dashboard}
            cc={cc}
            enrolledProgressReps={enrolledProgressReps}
            emptyActionPhase={repProgressActionPhase}
          />
        </ScrollPop>

        {belowLeaderboard ? <div className="mt-auto min-w-0 pb-2 pt-2">{belowLeaderboard}</div> : null}
      </div>
    </div>
  );
}
