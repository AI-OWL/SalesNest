'use client';

import { useMemo } from 'react';

import { ModulePerformanceTable } from '@/components/ui/server-management-table';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';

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
    <section aria-label="Module throughput" className="min-w-0">
      <ModulePerformanceTable
        className="min-h-[min(520px,58vh)] lg:min-h-[480px]"
        title="Module throughput"
        subtitle="Pass rates and scores by module from your heatmap — tap a row for a coaching snapshot (local preview)."
        modules={moduleRows}
      />
    </section>
  );
}
