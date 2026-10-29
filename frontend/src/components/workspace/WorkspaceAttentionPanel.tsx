'use client';

import { useMemo } from 'react';
import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { RecentNotificationsCard } from '@/components/notifications/RecentNotificationsCard';
import type { WorkspaceOnboardingPhase } from '@/lib/workspace/workspaceOnboardingCta';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { buildOpsTrainingFallback } from '@/components/workspace/ops/useWorkspaceOpsData';
import { cn } from '@/lib/utils';

export type WorkspaceAttentionPanelProps = {
  cc: CommandCenterResponse;
  dashboard: EnhancedDashboardData;
  teamAnalytics: TeamAnalyticsLite;
  onboardingPhase?: WorkspaceOnboardingPhase;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  dateRange?: AnalyticsDateRange;
  className?: string;
  /** Fires with `true` once this panel has confirmed it has nothing to show. */
  onEmptyStateChange?: (isEmpty: boolean) => void;
};

/** Notifications beside Company Information — falls back to Training in progress when empty. */
export function WorkspaceAttentionPanel({
  dashboard,
  teamAnalytics,
  className,
  onEmptyStateChange,
}: WorkspaceAttentionPanelProps) {
  // Local derive only — do not kick off workspace-ops network (voice/CRM/billing).
  const trainingFallback = useMemo(
    () => buildOpsTrainingFallback(teamAnalytics, dashboard),
    [teamAnalytics, dashboard],
  );

  return (
    <RecentNotificationsCard
      className={cn('h-full min-h-0 w-full flex-1', className)}
      trainingFallback={trainingFallback}
      onEmptyStateChange={onEmptyStateChange}
    />
  );
}
