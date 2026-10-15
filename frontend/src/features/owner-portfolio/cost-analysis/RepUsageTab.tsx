'use client';

import { useMemo, useState } from 'react';
import { UserRound } from 'lucide-react';
import { ProgressBar } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { formatMinutes, type CostAnalysisModel } from '@/features/owner-portfolio/cost-analysis/model';
import type { CostAnalysisSelection } from '@/features/owner-portfolio/cost-analysis/CostAnalysisReportDrawer';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  PeopleEmptyState,
  PeopleToggleGroup,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';

type SortId = 'minutes' | 'sessions' | 'learning';

export function RepUsageTab({
  model,
  onSelect,
}: {
  model: CostAnalysisModel;
  onSelect?: (s: CostAnalysisSelection) => void;
}) {
  const [sort, setSort] = useState<SortId>('minutes');

  const rows = useMemo(() => {
    const copy = [...model.repUsage];
    copy.sort((a, b) => {
      if (sort === 'sessions') return b.sessions - a.sessions || b.minutes - a.minutes;
      if (sort === 'learning') return b.learningMinutes - a.learningMinutes;
      return b.minutes - a.minutes || b.sessions - a.sessions;
    });
    return copy;
  }, [model.repUsage, sort]);

  const paged = usePeoplePagedRows(rows);
  const maxMinutes = Math.max(...model.repUsage.map((rep) => rep.minutes), 1);
  const idle = Math.max(0, model.seats.members - model.repUsage.length);

  if (model.repUsage.length === 0) {
    return (
      <PeoplePanel>
        <PeopleEmptyState
          icon={UserRound}
          title={`No rep usage yet at ${model.branchName}`}
          detail="Individual minutes and sessions appear after practice calls or module work."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className={PR.gapCards}>
      <PeoplePagedTableShell
        icon={UserRound}
        iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
        title="Usage by rep"
        subtitle={`${rows.length} active · ${idle} idle · click a row`}
        toolbar={
          <PeopleToggleGroup<SortId>
            value={sort}
            onChange={setSort}
            ariaLabel="Sort rep usage"
            options={[
              { id: 'minutes', label: 'Minutes' },
              { id: 'sessions', label: 'Sessions' },
              { id: 'learning', label: 'Study' },
            ]}
          />
        }
        columns={
          <>
            <TeamTableHeadCell>Rep</TeamTableHeadCell>
            <TeamTableHeadCell className="min-w-[180px]">Minutes</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[100px]">Sessions</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[110px]">Study</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[110px]">Enrollments</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[100px]">Modules</TeamTableHeadCell>
          </>
        }
        colSpan={6}
        empty="No reps have usage in this period."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[760px]"
      >
        {paged.slice.map((rep, i) => (
          <TeamTableDataRow
            key={rep.id}
            index={i}
            className={onSelect ? 'cursor-pointer' : undefined}
            onClick={() => onSelect?.({ kind: 'rep', row: rep })}
            onKeyDown={(e) => {
              if (!onSelect) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect({ kind: 'rep', row: rep });
              }
            }}
            tabIndex={onSelect ? 0 : undefined}
            role={onSelect ? 'button' : undefined}
            aria-label={onSelect ? `Open ${rep.name}` : undefined}
          >
            <TeamTableCell compact>
              <p className="truncate font-medium text-[color:var(--t1)]">{rep.name}</p>
            </TeamTableCell>
            <TeamTableCell compact>
              <div className="flex items-center gap-2.5">
                <ProgressBar
                  className="min-w-[72px]"
                  size="xs"
                  value={(rep.minutes / maxMinutes) * 100}
                  tone="info"
                />
                <span className="shrink-0 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                  {formatMinutes(rep.minutes)}
                </span>
              </div>
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {rep.sessions}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {formatMinutes(rep.learningMinutes)}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {rep.enrollments}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
              {rep.modulesCompleted}
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
