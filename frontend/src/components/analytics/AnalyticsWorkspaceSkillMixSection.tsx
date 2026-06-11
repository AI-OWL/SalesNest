'use client';

import { useMemo } from 'react';

import { AnalyticsDateRangeControl } from '@/components/analytics/AnalyticsDateRangeControl';
import { WorkspaceKpiChartsRow } from '@/components/workspace/WorkspaceKpiChartsRow';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import { buildCommandCenterResponse } from '@/features/hatch-admin/lib/commandCenterBuilder';
import { useHatchCommandCenterData } from '@/features/hatch-admin/hooks/useHatchCommandCenterData';
import { useAuthStore } from '@/store/authStore';
import type { UserRole } from '@/store/authStore';

const MANAGER_ROLES = new Set<UserRole>(['owner', 'admin', 'manager']);

/**
 * Workspace “Skill mix” + “Distribution / Where reps lean” charts — shared data path with the workspace
 * dashboard, rendered on Analytics for managers who track cohort shape off the main workspace.
 */
export function AnalyticsWorkspaceSkillMixSection() {
  const { role } = useAuthStore();
  const {
    dashboard,
    enhancedDashboard,
    dateRange,
    setDateRange,
    teamAnalytics,
    enrolledProgressReps,
  } = useHatchCommandCenterData();

  const effectiveDashboard = useMemo((): EnhancedDashboardData | null => {
    if (enhancedDashboard) return enhancedDashboard;
    if (!dashboard) return null;
    return {
      ...dashboard,
      team_stats: {
        total_enrolled: 0,
        in_progress: 0,
        completed: 0,
        graduated: 0,
        avg_progress_percent: 0,
      },
      course_summary: {
        id: null,
        title: null,
        status: null,
        module_count: 0,
        has_content: false,
      },
    };
  }, [dashboard, enhancedDashboard]);

  const cc = useMemo(
    () =>
      effectiveDashboard
        ? buildCommandCenterResponse(effectiveDashboard, teamAnalytics, enrolledProgressReps)
        : null,
    [effectiveDashboard, teamAnalytics, enrolledProgressReps],
  );

  if (!MANAGER_ROLES.has(role)) return null;
  if (!effectiveDashboard || !cc) return null;

  return (
    <section aria-label="Team skill mix charts" className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <AnalyticsDateRangeControl
          value={dateRange}
          onChange={setDateRange}
          ariaLabel="Skill mix time range"
        />
      </div>
      <WorkspaceKpiChartsRow
        dashboard={effectiveDashboard}
        cc={cc}
        dateRange={dateRange}
      />
    </section>
  );
}
