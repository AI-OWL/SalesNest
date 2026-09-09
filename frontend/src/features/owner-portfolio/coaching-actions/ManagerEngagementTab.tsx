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
  const scored = model.managerEngagement.filter((m) => m.engagementScore != null);
  const avgScore =
    scored.length > 0
      ? Math.round(
          scored.reduce((s, m) => s + (m.engagementScore ?? 0), 0) / scored.length,
        )
      : null;
  const slowResponse = model.managerEngagement.filter(
    (m) => m.responseHours != null && m.responseHours >= 24,
  ).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Manager response lag from pending coaching alerts. Login cadence, coaching session counts,
        and DNA edits stay blank until those feeds exist.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Managers tracked',
            value: String(model.managerEngagement.length),
            caption:
              avgScore != null ? `Avg engagement ${avgScore}` : 'Engagement score not wired yet',
            icon: UserCog,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Disengaged',
            value: String(disengaged.length),
            caption: 'Slow review or bottleneck signals',
            icon: WifiOff,
            iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
            valueClassName: disengaged.length > 0 ? 'text-[color:var(--a)]' : undefined,
          },
          {
            title: 'Slow to respond',
            value: String(slowResponse),
            caption: '≥24h on pending reviews',
            icon: Clock3,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
        ]}
      />

      <PeoplePagedTableShell
        icon={Activity}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Manager engagement"
        subtitle="Pending reviews · response time · lag flag. Other columns await source feeds."
        columns={
          <>
            <TeamTableHeadCell>Manager</TeamTableHeadCell>
            <TeamTableHeadCell>Store</TeamTableHeadCell>
            <TeamTableHeadCell>Pending</TeamTableHeadCell>
            <TeamTableHeadCell>Response time</TeamTableHeadCell>
            <TeamTableHeadCell>Lag</TeamTableHeadCell>
            <TeamTableHeadCell>Logins / wk</TeamTableHeadCell>
            <TeamTableHeadCell>Coaching logged</TeamTableHeadCell>
            <TeamTableHeadCell>DNA edits</TeamTableHeadCell>
            <TeamTableHeadCell>Score</TeamTableHeadCell>
            <TeamTableHeadCell>Flag</TeamTableHeadCell>
          </>
        }
        colSpan={10}
        empty="No manager lag or friction signals in this portfolio yet."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[1100px]"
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
              {row.pendingReviews}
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
            <TeamTableCell compact className="text-[color:var(--t2)]">
              {row.lagLabel ?? '—'}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.loginFrequencyPerWeek ?? '—'}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.coachingSessionsLogged ?? '—'}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.dnaEditsMade ?? '—'}
            </TeamTableCell>
            <TeamTableCell compact>
              {row.engagementScore == null ? (
                <span className="text-[12px] text-[color:var(--t2)]">—</span>
              ) : (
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
              )}
            </TeamTableCell>
            <TeamTableCell compact>
              {row.disengaged ? (
                <ToneChip tone="amber">Needs attention</ToneChip>
              ) : (
                <span className="text-[12px] text-[color:var(--t2)]">—</span>
              )}
            </TeamTableCell>
          </tr>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
