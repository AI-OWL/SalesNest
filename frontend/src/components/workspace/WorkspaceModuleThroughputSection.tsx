'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import { ModulePerformanceTable } from '@/components/ui/server-management-table';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { cn } from '@/lib/utils';

import { buildModulePerformanceRows } from '@/components/workspace/workspaceModuleRows';

export type WorkspaceModuleThroughputSectionProps = {
  dashboard: EnhancedDashboardData;
  cc: CommandCenterResponse;
  teamAnalytics: TeamAnalyticsLite;
};

/**
 * Full-width module throughput — former cohort row; heatmap-backed where available.
 */
export function WorkspaceModuleThroughputSection({
  dashboard,
  cc,
  teamAnalytics,
}: WorkspaceModuleThroughputSectionProps) {
  const moduleRows = useMemo(
    () => buildModulePerformanceRows(teamAnalytics, dashboard, cc),
    [teamAnalytics, dashboard, cc],
  );

  return (
    <section aria-label="Module throughput" className="min-w-0 shrink-0 pt-5 sm:pt-8">
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t2)]">Throughput</p>
          <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-base">
            Module throughput
          </h2>
          <p className="mt-2 max-w-[min(100%,64ch)] text-[12px] leading-relaxed text-[color:var(--t2)]">
            Pass rates and scores by module from your heatmap — tap a row for a coaching snapshot (local preview).
          </p>
        </div>
        <Link
          href="/library"
          className={cn(
            'group/cta inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-[9px] border border-[color:var(--line2)]',
            'bg-[color:var(--s3)] px-3 py-2 text-[12px] font-medium text-[color:var(--t1)] transition-[background-color,color,border-color] duration-[120ms] ease-out',
            'hover:bg-[color:var(--s4)]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
          )}
          aria-label="Open Library for full module list, editing, and analysis"
        >
          View modules in Library
          <ArrowRight className="size-3.5 shrink-0 text-[color:var(--t2)] transition-colors duration-[120ms] group-hover/cta:text-[color:var(--t1)]" strokeWidth={2} aria-hidden />
        </Link>
      </div>
      <ModulePerformanceTable bare modules={moduleRows} />
    </section>
  );
}
