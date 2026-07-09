'use client';

import { Clock, UserPlus, Users } from 'lucide-react';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';

type TeamInviteInlineSummaryProps = {
  rosterCount: number;
  pendingCount: number;
  repCount: number;
  loading?: boolean;
};

const KPI_TILE_SURFACE =
  'min-h-[156px] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-[0_2px_12px_rgba(0,0,0,0.22)]';

export function TeamInviteInlineSummary({
  rosterCount,
  pendingCount,
  repCount,
  loading,
}: TeamInviteInlineSummaryProps) {
  if (loading) {
    return (
      <section aria-label="Invite summary" className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <div key={key} className={`${KPI_TILE_SURFACE} animate-pulse`} aria-hidden />
        ))}
      </section>
    );
  }

  return (
    <section aria-label="Invite summary" className="grid grid-cols-2 gap-3 xl:grid-cols-3">
      <WorkspaceKpiStatisticCard
        title="On roster"
        valueDisplay={String(rosterCount)}
        deltaDisplay="—"
        tone="neutral"
        comparisonLead="active members"
        priorDisplay="Joined your workspace"
        headerIcon={Users}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
      />
      <WorkspaceKpiStatisticCard
        title="Pending invites"
        valueDisplay={String(pendingCount)}
        deltaDisplay="—"
        tone="neutral"
        comparisonLead="awaiting accept"
        priorDisplay="Email invites sent"
        headerIcon={Clock}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
      />
      <WorkspaceKpiStatisticCard
        title="Sales reps"
        valueDisplay={String(repCount)}
        deltaDisplay="—"
        tone="neutral"
        comparisonLead="practice seats"
        priorDisplay="Rep role"
        headerIcon={UserPlus}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
      />
    </section>
  );
}
