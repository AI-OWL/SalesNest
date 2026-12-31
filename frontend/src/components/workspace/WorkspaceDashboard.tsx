'use client';

import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type {
  CommandCenterResponse,
  TeamAnalyticsLite,
} from '@/features/hatch-admin/types/commandCenterTypes';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { AdminTeamOverview } from '@/components/workspace/AdminTeamOverview';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import { workspaceEmptyStateCopy } from '@/lib/workspace/workspaceOnboardingCta';
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
} from '@/lib/companyDnaQuery';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';

export type WorkspaceDashboardProps = {
  dashboard: EnhancedDashboardData;
  displayFirstName: string;
  industryLine?: string | null;
  dateRange: AnalyticsDateRange;
  onDateRangeChange: (range: AnalyticsDateRange) => void;
  rangeDays: number;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  showDateRange?: boolean;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  belowLeaderboard?: ReactNode;
  compactToLog?: boolean;
};

export function WorkspaceDashboard({
  dashboard,
  displayFirstName,
  dateRange,
  cc,
  teamAnalytics,
  enrolledProgressReps,
  belowLeaderboard,
}: WorkspaceDashboardProps) {
  useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const enrolledCount = Math.max(
    dashboard.team_stats?.total_enrolled ?? 0,
    enrolledProgressReps?.length ?? 0,
    cc.rep_details?.length ?? 0,
  );
  const hasHeatmap = (teamAnalytics?.heatmap?.length ?? 0) > 0;

  const { phase: onboardingPhase, pendingInviteCount, hasTeam } = useWorkspaceOnboardingPhase({
    totalEnrolled: enrolledCount,
    moduleCount: dashboard.course_summary?.module_count,
    hasRepAnalyticsData:
      hasHeatmap || (cc.rep_details?.length ?? 0) > 0 || (enrolledProgressReps?.length ?? 0) > 0,
  });
  const setupCopy = workspaceEmptyStateCopy(onboardingPhase, { pendingInviteCount });

  const showDataSetupPrompt = useMemo(
    () => !hasHeatmap && enrolledCount === 0 && !hasTeam && onboardingPhase === 'invite_team',
    [hasHeatmap, enrolledCount, hasTeam, onboardingPhase],
  );

  return (
    <div className="page-enter flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased">
      <div className="flex min-h-full min-w-0 flex-1 flex-col gap-[14px] overflow-y-auto px-4 pb-12 pt-0 sm:px-7">
        {showDataSetupPrompt ? (
          <section
            aria-label="Get started"
            className="mt-6 rounded-2xl border border-[color:var(--bb)] bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s2))] px-6 py-6 sm:px-8 sm:py-7"
          >
            <p className="text-sn-xs font-bold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              Get started
            </p>
            <h2 className="mt-2 text-[clamp(1.35rem,2.8vw,1.65rem)] font-bold tracking-[-0.03em] text-[color:var(--t1)]">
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

        <AdminTeamOverview
          dashboard={dashboard}
          displayFirstName={displayFirstName}
          cc={cc}
          teamAnalytics={teamAnalytics}
          enrolledProgressReps={enrolledProgressReps}
          dateRange={dateRange}
        />

        {belowLeaderboard ? <div className="mt-auto min-w-0 pb-2 pt-2">{belowLeaderboard}</div> : null}
      </div>
    </div>
  );
}
