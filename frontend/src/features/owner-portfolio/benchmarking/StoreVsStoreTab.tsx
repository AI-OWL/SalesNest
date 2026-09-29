'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Building2, Search } from 'lucide-react';
import { ToneChip } from '@/components/analytics/analyticsUi';
import { Input } from '@/components/ui/input';
import {
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import {
  CompareWithOtherBranches,
  OwnerSelectBranchEmpty,
  useOwnerActiveBranch,
} from '@/features/owner-portfolio/branch';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { selectDealership } from '@/features/owner-portfolio/api';
import { cn } from '@/lib/utils';
import {
  readinessTone,
  type BenchmarkingModel,
  type StoreLeaderboardRow,
} from '@/features/owner-portfolio/benchmarking/model';

type SortKey =
  | 'store'
  | 'readiness'
  | 'ramp'
  | 'turnover'
  | 'close';

type SortDir = 'asc' | 'desc';

/** Lower-is-better columns open ascending on first click. */
const LOWER_BETTER: SortKey[] = ['ramp', 'turnover'];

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
          'inline-flex items-center gap-1 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]',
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

function compare(a: StoreLeaderboardRow, b: StoreLeaderboardRow, key: SortKey, dir: SortDir) {
  const mul = dir === 'asc' ? 1 : -1;
  let cmp = 0;
  switch (key) {
    case 'store':
      cmp = a.store.localeCompare(b.store);
      break;
    case 'readiness':
      cmp = (a.readinessAvg ?? -1) - (b.readinessAvg ?? -1);
      break;
    case 'ramp':
      cmp = (a.rampDays ?? 999) - (b.rampDays ?? 999);
      break;
    case 'turnover':
      cmp = (a.turnoverRate ?? 999) - (b.turnoverRate ?? 999);
      break;
    case 'close':
      cmp = (a.closeRate ?? -1) - (b.closeRate ?? -1);
      break;
  }
  if (cmp === 0) cmp = a.store.localeCompare(b.store);
  return cmp * mul;
}

export function StoreVsStoreTab({ model }: { model: BenchmarkingModel }) {
  const router = useRouter();
  const { active } = useOwnerActiveBranch();
  const [search, setSearch] = useState('');
  // Default worst-first: readiness ascending
  const [sortKey, setSortKey] = useState<SortKey>('readiness');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  const current = active
    ? model.leaderboard.find((r) => r.id === active.id || r.store === active.name) ?? null
    : null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = q
      ? model.leaderboard.filter((r) => r.store.toLowerCase().includes(q))
      : model.leaderboard;
    return [...rows].sort((a, b) => compare(a, b, sortKey, sortDir));
  }, [model.leaderboard, search, sortKey, sortDir]);

  const paged = usePeoplePagedRows(filtered);

  const openStore = useMutation({
    mutationFn: async (dealershipId: string) => {
      const res = await selectDealership(dealershipId);
      if (res.error) throw new Error(res.error);
      return dealershipId;
    },
    onSuccess: () => {
      router.push('/owner');
    },
  });

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir(LOWER_BETTER.includes(key) ? 'asc' : 'desc');
  };

  if (!active) {
    return <OwnerSelectBranchEmpty tabName="Store vs Store" />;
  }

  const currentTone = readinessTone(current?.readinessAvg);

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-sn-sm text-[color:var(--t2)]">
        {active.name} readiness, ramp, and close rate. Compare other rooftops only when you expand
        the comparison.
      </p>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ['Readiness', current?.readinessAvg != null ? String(current.readinessAvg) : '0'],
            ['Ramp', current?.rampDays != null ? `${current.rampDays}d` : '0'],
            ['Turnover', current?.turnoverRate != null ? `${current.turnoverRate}%` : '0'],
            ['Close rate', current?.closeRate != null ? `${current.closeRate}%` : '0'],
          ] as const
        ).map(([label, value]) => (
          <div
            key={label}
            className="rounded-[11px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3"
          >
            <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t2)]">
              {label}
            </p>
            <p
              className="mt-1 text-sn-lg font-bold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]"
              style={label === 'Readiness' && current?.readinessAvg != null ? { color: currentTone === 'green' ? 'var(--g)' : currentTone === 'amber' ? 'var(--a)' : currentTone === 'red' ? 'var(--r)' : undefined } : undefined}
            >
              {value}
            </p>
          </div>
        ))}
      </div>

      <CompareWithOtherBranches>
      <p className="text-sn-sm text-[color:var(--t2)]">
        All stores ranked by readiness, ramp, and close rate, lowest first. Click a row to open
        that store in Portfolio Health.
      </p>

      <PeoplePagedTableShell
        icon={Building2}
        iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
        title="Store vs store"
        subtitle={
          sortKey === 'readiness' && sortDir === 'asc'
            ? 'Sorted worst first by readiness · click a column to change'
            : `Sorted by ${sortKey} · ${sortDir === 'asc' ? 'ascending' : 'descending'}`
        }
        toolbar={
          <div className="relative w-full min-w-[180px] sm:ml-auto sm:w-[240px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search store"
              className="h-8 border-[color:var(--line2)] bg-[color:var(--s3)] pl-8 text-sn-sm shadow-none"
              aria-label="Filter stores by name"
            />
          </div>
        }
        columns={
          <>
            <SortableHead
              label="Store"
              active={sortKey === 'store'}
              dir={sortDir}
              onClick={() => toggleSort('store')}
            />
            <SortableHead
              label="Readiness avg"
              active={sortKey === 'readiness'}
              dir={sortDir}
              onClick={() => toggleSort('readiness')}
            />
            <SortableHead
              label="Ramp time"
              active={sortKey === 'ramp'}
              dir={sortDir}
              onClick={() => toggleSort('ramp')}
            />
            <SortableHead
              label="Turnover rate"
              active={sortKey === 'turnover'}
              dir={sortDir}
              onClick={() => toggleSort('turnover')}
            />
            <SortableHead
              label="Close rate"
              active={sortKey === 'close'}
              dir={sortDir}
              onClick={() => toggleSort('close')}
            />
          </>
        }
        colSpan={5}
        empty="No stores match this search."
        emptyContent={
          model.leaderboard.length === 0 ? (
            <PeopleEmptyState
              icon={Building2}
              title="No stores in this portfolio yet"
              detail="Add rooftops under Locations, then return here to compare readiness and ramp."
            />
          ) : (
            <PeopleEmptyState
              icon={Search}
              title="No stores match this search"
              detail="Try a different store name, or clear the filter."
            />
          )
        }
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={paged.pageSize}
        onPageChange={paged.setPage}
        onPageSizeChange={paged.setPageSize}
        minWidthClass="min-w-[820px]"
      >
        {paged.slice.map((row, i) => {
          const tone = readinessTone(row.readinessAvg);
          return (
            <TeamTableDataRow
              key={row.id}
              index={i}
              className={cn(
                'cursor-pointer',
                openStore.isPending && 'opacity-70',
                row.id === active.id && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)]',
              )}
              onClick={() => {
                if (openStore.isPending) return;
                openStore.mutate(row.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (!openStore.isPending) openStore.mutate(row.id);
                }
              }}
              tabIndex={0}
              role="link"
              aria-label={`Open ${row.store} in Portfolio Health`}
            >
              <TeamTableCell compact className="font-medium">
                <span className="block">{row.store}</span>
                <span className="mt-0.5 block text-sn-xs font-normal text-[color:var(--t2)]">
                  {row.brand}
                </span>
              </TeamTableCell>
              <TeamTableCell compact>
                {row.readinessAvg == null ? (
                  <span className="text-[color:var(--t2)]">0</span>
                ) : (
                  <ToneChip tone={tone}>{row.readinessAvg}</ToneChip>
                )}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.rampDays == null ? '0' : `${row.rampDays}d`}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.turnoverRate == null ? '0' : `${row.turnoverRate}%`}
              </TeamTableCell>
              <TeamTableCell compact className="tabular-nums text-[color:var(--t2)]">
                {row.closeRate == null ? '0' : `${row.closeRate}%`}
              </TeamTableCell>
            </TeamTableDataRow>
          );
        })}
      </PeoplePagedTableShell>
      </CompareWithOtherBranches>
    </div>
  );
}
