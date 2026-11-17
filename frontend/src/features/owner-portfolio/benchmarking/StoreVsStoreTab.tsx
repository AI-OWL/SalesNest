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
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { selectDealership } from '@/features/owner-portfolio/api';
import { cn } from '@/lib/utils';
import {
  readinessTone,
  type BenchmarkingModel,
  type StoreLeaderboardRow,
} from '@/features/owner-portfolio/benchmarking/model';
import {
  OwnerAnalyticsChartRow,
  OwnerRooftopBandChart,
  OwnerRooftopReadinessChart,
} from '@/features/owner-portfolio/ownerAnalyticsCharts';

type SortKey = 'store' | 'readiness' | 'ramp' | 'turnover' | 'close';
type SortDir = 'asc' | 'desc';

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
          'inline-flex items-center gap-1 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)] transition-opacity hover:opacity-80',
          !active && 'opacity-70',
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
  const [sortKey, setSortKey] = useState<SortKey>('readiness');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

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

  const title = active
    ? `Rooftops · ${model.leaderboard.length} · ${active.name} selected`
    : `Rooftops · ${model.leaderboard.length}`;

  return (
    <div className="space-y-4 sm:space-y-5">
      <OwnerAnalyticsChartRow>
        <OwnerRooftopReadinessChart rows={model.leaderboard} />
        <OwnerRooftopBandChart rows={model.leaderboard} />
      </OwnerAnalyticsChartRow>

      <PeoplePagedTableShell
      icon={Building2}
      iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
      title={title}
      toolbar={
        <div className="relative w-full min-w-[180px] sm:ml-auto sm:w-[240px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t1)] opacity-50"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search store"
            className="h-8 border-[color:var(--line2)] bg-[color:var(--s1)] pl-8 text-sn-sm shadow-none"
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
            label="Readiness"
            active={sortKey === 'readiness'}
            dir={sortDir}
            onClick={() => toggleSort('readiness')}
          />
          <SortableHead
            label="Ramp"
            active={sortKey === 'ramp'}
            dir={sortDir}
            onClick={() => toggleSort('ramp')}
          />
          <SortableHead
            label="Turnover"
            active={sortKey === 'turnover'}
            dir={sortDir}
            onClick={() => toggleSort('turnover')}
          />
          <SortableHead
            label="Close"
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
        const isActive = active?.id === row.id;
        return (
          <TeamTableDataRow
            key={row.id}
            index={i}
            className={cn(
              'cursor-pointer',
              openStore.isPending && 'opacity-70',
              isActive && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)]',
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
            <TeamTableCell compact className="font-medium text-[color:var(--t1)]">
              <span className="block">{row.store}</span>
              {row.brand ? (
                <span className="mt-0.5 block text-sn-xs font-normal text-[color:var(--t1)] opacity-70">
                  {row.brand}
                </span>
              ) : null}
            </TeamTableCell>
            <TeamTableCell compact>
              {row.readinessAvg == null ? (
                <span className="text-[color:var(--t1)]">—</span>
              ) : (
                <ToneChip tone={tone}>{row.readinessAvg}</ToneChip>
              )}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t1)]">
              {row.rampDays == null ? '—' : `${row.rampDays}d`}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t1)]">
              {row.turnoverRate == null ? '—' : `${row.turnoverRate}%`}
            </TeamTableCell>
            <TeamTableCell compact className="tabular-nums text-[color:var(--t1)]">
              {row.closeRate == null ? '—' : `${row.closeRate}%`}
            </TeamTableCell>
          </TeamTableDataRow>
        );
      })}
    </PeoplePagedTableShell>
    </div>
  );
}