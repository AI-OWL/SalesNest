'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Medal, Trophy } from 'lucide-react';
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
import {
  formatMoneyShort,
  type BenchmarkingModel,
  type StoreLeaderboardRow,
} from '@/features/owner-portfolio/benchmarking/model';

type SortKey =
  | 'rank'
  | 'store'
  | 'ramp'
  | 'completion'
  | 'quiz'
  | 'readiness'
  | 'close'
  | 'rpr'
  | 'turnover'
  | 'composite';

type SortDir = 'asc' | 'desc';

function SortableHead({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  onClick: () => void;
}) {
  return (
    <TeamTableHeadCell>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          'inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)]',
          active && 'text-[color:var(--t1)]',
        )}
      >
        {label}
        {active ? (
          dir === 'asc' ? (
            <ArrowUp className="size-3 opacity-70" aria-hidden />
          ) : (
            <ArrowDown className="size-3 opacity-70" aria-hidden />
          )
        ) : null}
      </button>
    </TeamTableHeadCell>
  );
}

function compare(
  a: StoreLeaderboardRow,
  b: StoreLeaderboardRow,
  key: SortKey,
  dir: SortDir,
  rankOf: (id: string) => number,
) {
  const mul = dir === 'asc' ? 1 : -1;
  let cmp = 0;
  switch (key) {
    case 'store':
      cmp = a.store.localeCompare(b.store);
      break;
    case 'ramp':
      cmp = (a.rampDays ?? 999) - (b.rampDays ?? 999);
      break;
    case 'completion':
      cmp = a.moduleCompletionPct - b.moduleCompletionPct;
      break;
    case 'quiz':
      cmp = (a.quizAvg ?? -1) - (b.quizAvg ?? -1);
      break;
    case 'readiness':
      cmp = a.readinessAvg - b.readinessAvg;
      break;
    case 'close':
      cmp = (a.closeRate ?? -1) - (b.closeRate ?? -1);
      break;
    case 'rpr':
      cmp = a.revenuePerRep - b.revenuePerRep;
      break;
    case 'turnover':
      cmp = a.turnoverRiskPct - b.turnoverRiskPct;
      break;
    case 'rank':
      cmp = rankOf(a.id) - rankOf(b.id);
      break;
    case 'composite':
    default:
      cmp = a.compositeScore - b.compositeScore;
      break;
  }
  if (cmp === 0) cmp = a.store.localeCompare(b.store);
  return cmp * mul;
}

export function StoreVsStoreTab({ model }: { model: BenchmarkingModel }) {
  const [sortKey, setSortKey] = useState<SortKey>('composite');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const defaultRank = useMemo(() => {
    const map = new Map<string, number>();
    [...model.leaderboard]
      .sort((a, b) => b.compositeScore - a.compositeScore)
      .forEach((r, i) => map.set(r.id, i + 1));
    return map;
  }, [model.leaderboard]);

  const sorted = useMemo(() => {
    return [...model.leaderboard].sort((a, b) =>
      compare(a, b, sortKey, sortDir, (id) => defaultRank.get(id) ?? 999),
    );
  }, [model.leaderboard, sortKey, sortDir, defaultRank]);

  const paged = usePeoplePagedRows(sorted, 12);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    // Lower-is-better columns default ascending
    setSortDir(key === 'ramp' || key === 'turnover' || key === 'rank' ? 'asc' : 'desc');
  };

  const top = model.leaderboard[0];
  const bottom = model.leaderboard[model.leaderboard.length - 1];

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Internal leaderboard across the whole portfolio — same rooftop metrics as Portfolio Health,
        ranked and sortable so you can see who is pulling ahead or falling behind.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Stores ranked',
            value: String(model.storeCount),
            caption: model.groupName,
            icon: Trophy,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Leader',
            value: top ? String(top.compositeScore) : '—',
            caption: top?.store ?? '—',
            icon: Medal,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
          },
          {
            title: 'Spread',
            value:
              top && bottom
                ? `${top.compositeScore - bottom.compositeScore} pts`
                : '—',
            caption: 'Composite score gap · first vs last',
            icon: Trophy,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
        ]}
      />

      <PeoplePagedTableShell
        icon={Trophy}
        iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        title="Store vs store leaderboard"
        subtitle="All stores · all core metrics. Click a column header to sort."
        columns={
          <>
            <SortableHead
              label="#"
              active={sortKey === 'composite' || sortKey === 'rank'}
              dir={sortDir}
              onClick={() => toggleSort('composite')}
            />
            <SortableHead
              label="Store"
              active={sortKey === 'store'}
              dir={sortDir}
              onClick={() => toggleSort('store')}
            />
            <TeamTableHeadCell>Brand</TeamTableHeadCell>
            <SortableHead
              label="Ramp"
              active={sortKey === 'ramp'}
              dir={sortDir}
              onClick={() => toggleSort('ramp')}
            />
            <SortableHead
              label="Modules"
              active={sortKey === 'completion'}
              dir={sortDir}
              onClick={() => toggleSort('completion')}
            />
            <SortableHead
              label="Quiz"
              active={sortKey === 'quiz'}
              dir={sortDir}
              onClick={() => toggleSort('quiz')}
            />
            <SortableHead
              label="Readiness"
              active={sortKey === 'readiness'}
              dir={sortDir}
              onClick={() => toggleSort('readiness')}
            />
            <SortableHead
              label="Close"
              active={sortKey === 'close'}
              dir={sortDir}
              onClick={() => toggleSort('close')}
            />
            <SortableHead
              label="Rev / rep"
              active={sortKey === 'rpr'}
              dir={sortDir}
              onClick={() => toggleSort('rpr')}
            />
            <SortableHead
              label="Turnover"
              active={sortKey === 'turnover'}
              dir={sortDir}
              onClick={() => toggleSort('turnover')}
            />
            <SortableHead
              label="Score"
              active={sortKey === 'composite'}
              dir={sortDir}
              onClick={() => toggleSort('composite')}
            />
          </>
        }
        colSpan={11}
        empty="No stores in this portfolio yet."
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        minWidthClass="min-w-[1100px]"
      >
        {paged.slice.map((row) => {
          const rank = defaultRank.get(row.id) ?? 0;
          return (
            <tr key={row.id} className={teamTableDataRowClass()}>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t3)]">
                {rank <= 3 ? (
                  <span
                    className={cn(
                      'inline-flex size-6 items-center justify-center rounded-full text-[11px] font-bold',
                      rank === 1 && 'bg-[color:color-mix(in_oklab,var(--g)_18%,var(--s4))] text-[color:var(--g)]',
                      rank === 2 && 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s4))] text-[color:var(--blue)]',
                      rank === 3 && 'bg-[color:color-mix(in_oklab,var(--a)_16%,var(--s4))] text-[color:var(--a)]',
                    )}
                  >
                    {rank}
                  </span>
                ) : (
                  rank
                )}
              </TeamTableCell>
              <TeamTableCell compact className="font-medium">
                {row.store}
              </TeamTableCell>
              <TeamTableCell compact className="text-[color:var(--t2)]">
                {row.brand}
              </TeamTableCell>
              <TeamTableCell compact>
                <ToneChip
                  tone={
                    row.rampDays == null
                      ? 'neutral'
                      : row.rampDays <= 14
                        ? 'green'
                        : row.rampDays <= 21
                          ? 'amber'
                          : 'red'
                  }
                >
                  {row.rampDays == null ? '—' : `${row.rampDays}d`}
                </ToneChip>
              </TeamTableCell>
              <TeamTableCell compact>
                <ToneChip
                  tone={
                    row.moduleCompletionPct >= 70
                      ? 'green'
                      : row.moduleCompletionPct >= 50
                        ? 'amber'
                        : 'red'
                  }
                >
                  {row.moduleCompletionPct}%
                </ToneChip>
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.quizAvg != null ? `${row.quizAvg}%` : '—'}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums font-medium">
                {row.readinessAvg}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.closeRate != null ? `${row.closeRate}%` : '—'}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums">
                {formatMoneyShort(row.revenuePerRep)}
              </TeamTableCell>
              <TeamTableCell compact>
                <ToneChip
                  tone={
                    row.turnoverRiskPct >= 18
                      ? 'red'
                      : row.turnoverRiskPct >= 12
                        ? 'amber'
                        : 'green'
                  }
                >
                  {row.turnoverRiskPct}%
                </ToneChip>
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums font-semibold">
                {row.compositeScore}
              </TeamTableCell>
            </tr>
          );
        })}
      </PeoplePagedTableShell>
    </div>
  );
}
