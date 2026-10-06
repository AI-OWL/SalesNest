'use client';

import type { EnhancedDashboardData, HatchRepProgressRow } from '@/features/hatch-admin/api';
import type { CommandCenterResponse, TeamAnalyticsLite } from '@/features/hatch-admin/types/commandCenterTypes';
import { RecentNotificationsCard } from '@/components/notifications/RecentNotificationsCard';
import type { WorkspaceOnboardingPhase } from '@/lib/workspace/workspaceOnboardingCta';
import { cn } from '@/lib/utils';

export type WorkspaceAttentionPanelProps = {
  cc: CommandCenterResponse;
  dashboard: EnhancedDashboardData;
  teamAnalytics: TeamAnalyticsLite;
  onboardingPhase?: WorkspaceOnboardingPhase;
  enrolledProgressReps?: readonly HatchRepProgressRow[];
  className?: string;
};

/** Notifications glimpse beside Company Information. */
export function WorkspaceAttentionPanel({ className }: WorkspaceAttentionPanelProps) {
  return <RecentNotificationsCard className={cn('h-full min-h-[280px] flex-1', className)} />;
}
