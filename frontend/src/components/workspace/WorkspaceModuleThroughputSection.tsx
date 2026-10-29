'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, Info, Layers } from 'lucide-react';

import { ModulePerformanceTable } from '@/components/ui/server-management-table';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { workspaceCopy } from '@/lib/branding/workspaceCopy';
import { workspaceEmptyStateCopy } from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

import { buildModulePerformanceRows, buildRepPerformanceRows } from '@/components/workspace/workspaceModuleRows';

export type WorkspaceModuleThroughputSectionProps = {
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
  rangeDays?: number;
  emptyActionPhase?: 'invite_team' | 'assign_course' | null;
};

/**
 * Full-width module performance table — heatmap-backed where available.
 */
export function WorkspaceModuleThroughputSection({
  dashboard,
  cc,
  teamAnalytics,
  rangeDays = 30,
  emptyActionPhase = 'invite_team',
}: WorkspaceModuleThroughputSectionProps) {
  const moduleRows = useMemo(
    () => buildModulePerformanceRows(teamAnalytics, dashboard, cc),
    [teamAnalytics, dashboard, cc],
  );
  const repRows = useMemo(
    () => buildRepPerformanceRows(teamAnalytics?.heatmap),
    [teamAnalytics],
  );

  const emptyCopy = emptyActionPhase ? workspaceEmptyStateCopy(emptyActionPhase) : null;

  return (
    <section aria-label="Module performance" className="min-w-0 shrink-0 pt-5 sm:pt-8">
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div
            className={cn(
              'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
              WORKSPACE_KPI_ICON_SHELL.violet,
            )}
            aria-hidden
          >
            <Layers className="size-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="text-sn-xs font-medium uppercase tracking-[0.04em] text-[color:var(--t2)]">
              {workspaceCopy.modulePerformance.eyebrow}
            </p>
            <div className="mt-0.5 flex min-w-0 items-center gap-1">
              <h2 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
                {workspaceCopy.modulePerformance.title}
              </h2>
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35"
                      aria-label="About Module performance"
                    >
                      <Info className="size-3.5" strokeWidth={2} aria-hidden />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-[240px] px-2.5 py-1.5">
                    <p className="text-xs leading-snug text-popover-foreground">
                      {workspaceCopy.modulePerformance.hint}
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </div>
        <Link
          href="/library"
          className={cn(
            'group/cta inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-[9px] border border-[color:var(--line2)]',
            'bg-[color:var(--s3)] px-3 py-2 text-sn-xs font-medium text-[color:var(--t1)] transition-[background-color,color,border-color] duration-150 ease-out',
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
        <ModulePerformanceTable bare modules={moduleRows} repRows={repRows} rangeDays={rangeDays} />
      ) : (
        <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
            {emptyCopy?.title || workspaceCopy.modulePerformance.emptyTitle}
          </p>
          <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">
            {emptyCopy?.description || workspaceCopy.modulePerformance.emptySub}
          </p>
          <WorkspaceOnboardingEmptyActions
            phase={emptyActionPhase}
            variant="repProgress"
            assignHref="/library?tab=courses"
            className="mt-4 [&_a]:rounded-xl [&_a]:px-5 [&_a]:py-2.5 [&_a]:text-sn-sm"
          />
        </div>
      )}
    </section>
  );
}
