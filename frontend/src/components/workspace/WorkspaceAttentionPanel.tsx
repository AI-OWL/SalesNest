'use client';

import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { RecentNotificationsCard } from '@/components/notifications/RecentNotificationsCard';
import type { WorkspaceOnboardingPhase } from '@/lib/workspace/workspaceOnboardingCta';
import { presetRange, type AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { useWorkspaceOpsData } from '@/components/workspace/ops/useWorkspaceOpsData';
import { cn } from '@/lib/utils';

export type WorkspaceAttentionPanelProps = {
  cc: CommandCenterResponse;
  dashboard: EnhancedDashboardData;
  teamAnalytics: TeamAnalyticsLite;
  onboardingPhase?: WorkspaceOnboardingPhase;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  dateRange?: AnalyticsDateRange;
  className?: string;
};

/** Notifications beside Company Information — falls back to Training in progress when empty. */
export function WorkspaceAttentionPanel({
  cc,
  dashboard,
  teamAnalytics,
  enrolledProgressReps,
  dateRange = presetRange(30),
  className,
}: WorkspaceAttentionPanelProps) {
  const ops = useWorkspaceOpsData({
    dateRange,
    dashboard,
    cc,
    teamAnalytics,
    enrolledProgressReps,
  });

  return (
    <RecentNotificationsCard
      className={cn('h-full min-h-0 w-full flex-1', className)}
      trainingFallback={{
        courses: ops.courses,
        lowPassModules: ops.lowPassModules,
      }}
    />
  );
}
