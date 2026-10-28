'use client';

import { useMemo, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type {
  CommandCenterResponse,
  TeamAnalyticsLite,
} from '@/features/hatch-admin/types/commandCenterTypes';
import { useAuthStore } from '@/store/authStore';
import { isStaffRole } from '@/lib/auth/roles';
import { WorkspaceCourseDesignCards } from '@/components/ui/course-design-cards';
import { CompanyDNACard } from '@/components/workspace/CompanyDNACard';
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
import { WorkspaceCoachingAlertsPanel } from '@/components/workspace/WorkspaceCoachingAlertsPanel';
import { OverviewHeroChart } from '@/components/workspace/OverviewHeroChart';
import { WorkspaceOpsSection } from '@/components/workspace/ops/WorkspaceOpsSection';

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

        <motion.div
          className="w-full min-w-0 shrink-0 pb-3"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1], delay: 0.04 }}
        >
          <OverviewHeroChart />
        </motion.div>

        <motion.section
          aria-label="Company Information and what to do next"
          className="min-w-0 pb-3"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1], delay: 0.32 }}
        >
          <div className="mb-3 mt-2 flex flex-col gap-2">
            <div>
              <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                {workspaceCopy.whatToDoNext.eyebrow}
              </p>
              <h2 className="mt-0.5 text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
                {workspaceCopy.whatToDoNext.title}
              </h2>
            </div>
          </div>

          <div className="grid min-w-0 grid-cols-1 items-stretch gap-3 lg:grid-cols-2 lg:gap-4">
            <motion.div
              className="flex h-full min-h-[28rem] min-w-0 flex-1 flex-col"
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30, delay: 0.38 }}
            >
              <CompanyDNACard />
            </motion.div>
            <motion.div
              className="flex h-full min-h-[28rem] min-w-0 flex-1 flex-col"
              initial={{ opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30, delay: 0.46 }}
            >
              <WorkspaceAttentionPanel
                cc={cc}
                dashboard={dashboard}
                teamAnalytics={teamAnalytics}
                onboardingPhase={onboardingPhase}
                enrolledProgressReps={enrolledProgressReps}
                dateRange={dateRange}
                className="h-full min-h-0 flex-1"
              />
            </motion.div>
          </div>
        </motion.section>

        <WorkspaceOpsSection
          dateRange={dateRange}
          dashboard={dashboard}
          cc={cc}
          teamAnalytics={teamAnalytics}
          enrolledProgressReps={enrolledProgressReps}
        />

        {isStaffRole(role) ? <WorkspaceCoachingAlertsPanel className="shrink-0" /> : null}

        <div className="min-w-0 shrink-0">
          <WorkspaceCourseDesignCards
            dashboard={dashboard}
            cc={cc}
            enrolledProgressReps={enrolledProgressReps}
            emptyActionPhase={repProgressActionPhase}
          />
        </div>

        <WorkspaceModuleThroughputSection
          dashboard={dashboard}
          cc={cc}
          teamAnalytics={teamAnalytics}
          rangeDays={rangeDays}
          emptyActionPhase={repProgressActionPhase}
        />

        {belowLeaderboard ? <div className="mt-auto min-w-0 pb-2 pt-2">{belowLeaderboard}</div> : null}
      </div>
    </div>
  );
}
