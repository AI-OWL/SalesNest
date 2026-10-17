'use client';

import { Activity } from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  OwnerSelectBranchEmpty,
  useOwnerActiveBranch,
} from '@/features/owner-portfolio/branch';
import { cn } from '@/lib/utils';
import type { CoachingActionsModel } from '@/features/owner-portfolio/coaching-actions/model';
import type { CoachingActionSelection } from '@/features/owner-portfolio/coaching-actions/CoachingActionReportDrawer';

function formatHours(h: number | null) {
  if (h == null) return '0';
  if (h < 24) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

export function ManagerEngagementTab({
  model,
  onSelect,
}: {
  model: CoachingActionsModel;
  onSelect?: (s: CoachingActionSelection) => void;
}) {
  const { active } = useOwnerActiveBranch();
  const scoped = active
    ? model.managerEngagement.filter((m) => m.store === active.name)
    : [];
  const paged = usePeoplePagedRows(scoped, 10);

  if (!active) {
    return <OwnerSelectBranchEmpty tabName="Manager Engagement" />;
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-sn-sm text-[color:var(--t2)]">
        Manager response lag from pending coaching alerts. Login cadence, coaching session counts,
        and DNA edits stay blank until those feeds exist.
      </p>

      <PeoplePagedTableShell
        icon={Activity}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title="Manager engagement"
        subtitle="Click a row for a compact engagement summary."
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
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[1100px]"
      >
        {paged.slice.map((row, i) => (
          <TeamTableDataRow
            key={row.id}
            index={i}
            className={onSelect ? 'cursor-pointer' : undefined}
            onClick={() => onSelect?.({ kind: 'manager', row })}
            onKeyDown={(e) => {
              if (!onSelect) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'manager', row });
              }
            }}
            tabIndex={onSelect ? 0 : undefined}
            role={onSelect ? 'button' : undefined}
            aria-label={onSelect ? `Open ${row.manager}` : undefined}
          >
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
              {row.lagLabel ?? '0'}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.loginFrequencyPerWeek ?? '0'}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.coachingSessionsLogged ?? '0'}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {row.dnaEditsMade ?? '0'}
            </TeamTableCell>
            <TeamTableCell compact>
              {row.engagementScore == null ? (
                <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">0</span>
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
              ) : null}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
