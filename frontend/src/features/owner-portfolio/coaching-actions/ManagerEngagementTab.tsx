'use client';

import { Activity, Clock3, UserCog, WifiOff } from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
import {
  PeopleKpiRow,
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  teamTableDataRowClass,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import type { CoachingActionsModel } from '@/features/owner-portfolio/coaching-actions/model';

function formatHours(h: number | null) {
  if (h == null) return '—';
  if (h < 24) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

export function ManagerEngagementTab({ model }: { model: CoachingActionsModel }) {
  const paged = usePeoplePagedRows(model.managerEngagement, 10);
  const disengaged = model.managerEngagement.filter((m) => m.disengaged);
  const avgScore =
    model.managerEngagement.length > 0
      ? Math.round(
          model.managerEngagement.reduce((s, m) => s + m.engagementScore, 0) /
            model.managerEngagement.length,
        )
      : 0;
  const slowResponse = model.managerEngagement.filter(
    (m) => m.responseHours != null && m.responseHours >= 24,
  ).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Leading indicator of store decline — disengaged managers show up here before revenue drops.
        Login cadence, coaching logged, DNA edits, and response time to flagged issues.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Managers tracked',
            value: String(model.managerEngagement.length),
            caption: `Avg engagement ${avgScore || '—'}`,
            icon: UserCog,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Disengaged',
            value: String(disengaged.length),
            caption: 'Below engagement threshold',
            icon: WifiOff,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: disengaged.length > 0 ? 'text-[color:var(--a)]' : undefined,
          },
          {
            title: 'Slow to respond',
            value: String(slowResponse),
            caption: '≥24h on flagged issues',
            icon: Clock3,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
        ]}
      />

      <PeoplePagedTableShell
        icon={Activity}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Manager engagement score"
        subtitle="Login frequency · coaching sessions · DNA edits · response time."
        columns={
          <>
            <TeamTableHeadCell>Manager</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Logins / wk</TeamTableHeadCell>
            <TeamTableHeadCell>Coaching logged</TeamTableHeadCell>
            <TeamTableHeadCell>DNA edits</TeamTableHeadCell>
            <TeamTableHeadCell>Response time</TeamTableHeadCell>
            <TeamTableHeadCell>Score</TeamTableHeadCell>
            <TeamTableHeadCell>Flag</TeamTableHeadCell>
          </>
        }
        colSpan={8}
        empty="No manager engagement signals in this portfolio yet."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[980px]"
      >
        {paged.slice.map((row) => (
          <tr key={row.id} className={teamTableDataRowClass()}>
            <TeamTableCell compact className="font-medium">
              {row.manager}
            </TeamTableCell>
            <TeamTableCell compact className="text-[color:var(--t2)]">
              {row.store}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {row.loginFrequencyPerWeek}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {row.coachingSessionsLogged}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums">
              {row.dnaEditsMade}
            </TeamTableCell>
            <TeamTableCell
              compact
              className={cn(
                'tabular-nums',
                row.responseHours != null && row.responseHours >= 24
                  ? 'text-[color:var(--a)]'
                  : 'text-[color:var(--t2)]',
              )}
            >
              {formatHours(row.responseHours)}
            </TeamTableCell>
            <TeamTableCell compact>
              <ToneChip
                tone={
                  row.engagementScore >= 70
                    ? 'green'
                    : row.engagementScore >= 45
                      ? 'amber'
                      : 'red'
                }
              >
                {row.engagementScore}
              </ToneChip>
            </TeamTableCell>
            <TeamTableCell compact>
              {row.disengaged ? (
                <ToneChip tone="amber">Disengaged</ToneChip>
              ) : (
                <span className="text-[12px] text-[color:var(--t3)]">—</span>
              )}
            </TeamTableCell>
          </tr>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
