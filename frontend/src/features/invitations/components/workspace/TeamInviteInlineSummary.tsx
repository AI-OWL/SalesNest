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
        priorDisplay="Active members"
        headerIcon={Users}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.sky}
        explain={{
          meaning: 'People who accepted an invite and joined your workspace.',
          calculation: 'Every role is counted: reps, managers, and admins.',
          breakdownTitle: 'Make-up',
          breakdown: [
            { label: 'Sales reps', value: String(repCount), share: rosterCount ? (repCount / rosterCount) * 100 : 0 },
            {
              label: 'Managers and admins',
              value: String(Math.max(0, rosterCount - repCount)),
              share: rosterCount ? (Math.max(0, rosterCount - repCount) / rosterCount) * 100 : 0,
            },
          ],
        }}
      />
      <WorkspaceKpiStatisticCard
        title="Pending invites"
        valueDisplay={String(pendingCount)}
        priorDisplay="Waiting to be accepted"
        headerIcon={Clock}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.orange}
        explain={{
          meaning: 'Invites you sent that haven’t been accepted yet.',
          calculation: 'Invites expire after a while. Expired ones drop out of this count and can be resent.',
        }}
      />
      <WorkspaceKpiStatisticCard
        title="Sales reps"
        valueDisplay={String(repCount)}
        priorDisplay="Practice seats in use"
        headerIcon={UserPlus}
        headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
        explain={{
          meaning: 'Members with the sales rep role. Each one uses a practice seat.',
          calculation: 'Managers and admins don’t use a seat.',
        }}
      />
    </section>
  );
}
