'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { ModulePerformanceTable } from '@/components/ui/server-management-table';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { useWorkspaceOnboardingPhase } from '@/hooks/useWorkspaceOnboardingPhase';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import { workspaceEmptyStateCopy } from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

import { buildModulePerformanceRows } from '@/components/workspace/workspaceModuleRows';

export type WorkspaceModuleThroughputSectionProps = {
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  rangeDays?: number;
};

/**
 * Full-width module performance table — heatmap-backed where available.
 */
export function WorkspaceModuleThroughputSection({
  dashboard,
  cc,
  teamAnalytics,
  rangeDays = 30,
}: WorkspaceModuleThroughputSectionProps) {
  const moduleRows = useMemo(
    () => buildModulePerformanceRows(teamAnalytics, dashboard, cc),
    [teamAnalytics, dashboard, cc],
  );

  const { repProgressActionPhase, onboardingReady } = useWorkspaceOnboardingPhase({
    totalEnrolled: dashboard.team_stats?.total_enrolled,
    moduleCount: dashboard.course_summary?.module_count,
    hasRepAnalyticsData: (moduleRows?.length ?? 0) > 0,
  });
  const emptyCopy =
    onboardingReady && repProgressActionPhase
      ? workspaceEmptyStateCopy(repProgressActionPhase)
      : null;

  return (
    <section aria-label="Module performance" className="min-w-0 shrink-0 pt-5 sm:pt-8">
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t2)]">
            {workspaceCopy.modulePerformance.eyebrow}
          </p>
          <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
            {workspaceCopy.modulePerformance.title}
          </h2>
          <p className="mt-2 max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
            {workspaceCopy.modulePerformance.sub}
          </p>
        </div>
        <Link
          href="/library"
          className={cn(
            'group/cta inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-[9px] border border-[color:var(--line2)]',
            'bg-[color:var(--s3)] px-3 py-2 text-[12px] font-medium text-[color:var(--t1)] transition-[background-color,color,border-color] duration-150 ease-out',
            'hover:bg-[color:var(--s4)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
          )}
          aria-label="Open Library for full module list and editing"
        >
          {workspaceCopy.modulePerformance.viewLibrary}
          <ArrowRight className="size-3.5 shrink-0 text-[color:var(--t2)] transition-colors duration-150 group-hover/cta:text-[color:var(--t1)]" strokeWidth={2} aria-hidden />
        </Link>
      </div>
      {moduleRows?.length ? (
        <ModulePerformanceTable bare modules={moduleRows} rangeDays={rangeDays} />
      ) : (
        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-4">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">
            {onboardingReady && repProgressActionPhase === 'assign_course'
              ? workspaceCopy.modulePerformance.emptyTitle
              : emptyCopy?.title || workspaceCopy.modulePerformance.emptyTitle}
          </p>
          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
            {onboardingReady && repProgressActionPhase === 'assign_course'
              ? 'Your team is ready — assign a course so reps can practice and module scores appear here.'
              : emptyCopy?.description || workspaceCopy.modulePerformance.emptySub}
          </p>
          <WorkspaceOnboardingEmptyActions
            phase={repProgressActionPhase}
            loading={!onboardingReady}
            variant="repProgress"
            assignHref="/library?tab=courses"
            className="mt-4 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-2.5 [&_a]:text-[13px]"
          />
        </div>
      )}
    </section>
  );
}
