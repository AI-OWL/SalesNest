'use client';

import { useMemo, useState } from 'react';
import { Clock3, UserRound, Users, Wallet } from 'lucide-react';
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
  PeopleKpiTiles,
  PeopleToggleGroup,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { formatMinutes, type CostAnalysisModel } from '@/features/owner-portfolio/cost-analysis/model';
import { cn } from '@/lib/utils';

type SortId = 'minutes' | 'sessions' | 'learning';

export function RepUsageTab({ model }: { model: CostAnalysisModel }) {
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

  const topShare = useMemo(() => {
    const total = model.repUsage.reduce((sum, rep) => sum + rep.minutes, 0);
    if (total <= 0) return null;
    const top = [...model.repUsage].sort((a, b) => b.minutes - a.minutes).slice(0, 3);
    const topMinutes = top.reduce((sum, rep) => sum + rep.minutes, 0);
    return { pct: Math.round((topMinutes / total) * 100), names: top.map((rep) => rep.name) };
  }, [model.repUsage]);

  const maxMinutes = Math.max(...model.repUsage.map((rep) => rep.minutes), 1);

  if (model.repUsage.length === 0) {
    return (
      <PeoplePanel>
        <PeopleEmptyState
          icon={UserRound}
          title={`No rep-level consumption yet at ${model.branchName}`}
          detail="Once reps complete practice calls or module work, their individual minute and session usage shows up here."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className={PR.gapCards}>
      <PeopleKpiTiles
        tiles={[
          {
            label: 'Reps consuming',
            value: String(model.repUsage.length),
            sub: `of ${model.seats.members} members on this rooftop`,
            icon: Users,
            tone: 'blue',
          },
          {
            label: 'Top 3 rep share',
            value: topShare ? `${topShare.pct}%` : '—',
            sub: topShare ? topShare.names.join(', ') : 'No metered minutes yet',
            icon: Wallet,
            tone: topShare && topShare.pct >= 70 ? 'amber' : 'green',
          },
          {
            label: 'Idle seats',
            value: String(Math.max(0, model.seats.members - model.repUsage.length)),
            sub: 'Members with no usage in the current period',
            icon: Clock3,
            tone: model.seats.members - model.repUsage.length > 0 ? 'amber' : 'green',
          },
        ]}
      />

      <PeoplePagedTableShell
        icon={UserRound}
        iconShell="bg-[color:var(--bt)] text-[color:var(--blue)]"
        title="Consumption by rep"
        subtitle={`${rows.length} reps with activity · ${model.periodLabel}`}
        toolbar={
          <PeopleToggleGroup<SortId>
            value={sort}
            onChange={setSort}
            ariaLabel="Sort rep consumption"
            options={[
              { id: 'minutes', label: 'By minutes' },
              { id: 'sessions', label: 'By sessions' },
              { id: 'learning', label: 'By study time' },
            ]}
          />
        }
        columns={
          <>
            <TeamTableHeadCell>Rep</TeamTableHeadCell>
            <TeamTableHeadCell className="min-w-[170px]">Voice minutes</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[110px]">Sessions</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Study time</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Enrollments</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[120px]">Modules done</TeamTableHeadCell>
            <TeamTableHeadCell className="w-[130px]">Assessments</TeamTableHeadCell>
          </>
        }
        colSpan={7}
        empty="No reps have consumption in this period."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[940px]"
      >
        {paged.slice.map((rep, i) => (
          <TeamTableDataRow key={rep.id} index={i}>
            <TeamTableCell compact>
              <p className="truncate font-medium text-[color:var(--t1)]">{rep.name}</p>
            </TeamTableCell>
            <TeamTableCell compact>
              <div className="flex items-center gap-2.5">
                <div className="h-[6px] min-w-[70px] flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--blue)]"
                    style={{ width: `${Math.max((rep.minutes / maxMinutes) * 100, 2)}%` }}
                  />
                </div>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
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
            <TeamTableCell compact className={cn('text-[13px]', PR.faint)}>
              {rep.quizAttempts} quiz · {rep.callAttempts} call
            </TeamTableCell>
          </TeamTableDataRow>
        ))}
      </PeoplePagedTableShell>
    </div>
  );
}
