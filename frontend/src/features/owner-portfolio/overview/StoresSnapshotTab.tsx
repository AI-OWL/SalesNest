'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Building2, LayoutGrid, List, Search, UserPlus, X } from 'lucide-react';
import { formatLocationScore, locationRiskRanks, type LocationScoreInput } from '@/lib/wording';
import { cn } from '@/lib/utils';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import {
  AnimatedTableRow,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import {
  OWNER_TABLE_PAGINATION_CLASS,
  OWNER_TABLE_SHELL_CLASS,
  PEOPLE_TABLE_BODY_CLASS,
  PEOPLE_TABLE_PAGE_SIZE,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { SnapshotFiltersBar } from './SnapshotFiltersBar';
import { StoreSnapshotCard } from './StoreSnapshotCard';
import {
  EMPTY_SNAPSHOT_FILTERS,
  filterAndSortStores,
  snapshotHealthKey,
  type SnapshotFilters,
  type SnapshotHealthKey,
  type StoreSortKey,
  type StoreViewMode,
  inviteManagerHref,
} from './storeSort';

function SnapshotManagerCell({ store }: { store: StoreSnapshot }) {
  const name = store.manager_name?.trim();
  if (name) {
    return <span className="truncate">{name}</span>;
  }
  return (
    <Link
      href={inviteManagerHref(store.dealership_id)}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex max-w-full items-center gap-1 truncate text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
    >
      <UserPlus className="size-3.5 shrink-0" aria-hidden />
      Invite manager
    </Link>
  );
}

function uniqueSorted(values: (string | null | undefined)[]) {
  return [...new Set(values.map((v) => (v || '').trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

function StoresTable({
  rows,
  onOpenStore,
  empty,
  page,
  pageCount,
  total,
  pageSize,
  onPageChange,
  scoreLines,
}: {
  rows: StoreSnapshot[];
  onOpenStore: (id: string) => void;
  scoreLines?: Map<string, string>;
  empty: ReactNode;
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPageChange: (p: number) => void;
}) {
  return (
    <section className={OWNER_TABLE_SHELL_CLASS}>
      <div className={PEOPLE_TABLE_BODY_CLASS}>
        <Table containerClassName="overflow-visible" className="min-w-[720px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-12 min-w-[150px] px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                Store
              </TableHead>
              <TableHead className="h-12 px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                Health
              </TableHead>
              <TableHead className="h-12 px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                7-day
              </TableHead>
              <TableHead className="h-12 px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                Modules
              </TableHead>
              <TableHead className="h-12 px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                Flagged
              </TableHead>
              <TableHead className="h-12 px-4 text-sn-sm font-semibold text-[color:var(--t1)]">
                Manager
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="p-0">
                  {empty}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((s, index) => (
                <AnimatedTableRow
                  key={s.dealership_id}
                  index={index}
                  className="cursor-pointer"
                  onClick={() => onOpenStore(s.dealership_id)}
                >
                  <TableCell className="px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate text-sn-base font-semibold text-[color:var(--t1)]">
                        {s.dealership_name}
                      </p>
                      <p className="mt-0.5 truncate text-sn-sm text-[color:var(--t1)]/75">
                        {[s.city, s.region].filter(Boolean).join(', ') || s.region}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    {s.data_insufficient ? (
                      <span className="text-sn-sm text-[color:var(--t3)]">Gathering data</span>
                    ) : (
                      <>
                        <span
                          className={cn(
                            'text-sn-base font-semibold tabular-nums',
                            s.health_score < 50 ? 'text-[color:var(--r)]' : 'text-[color:var(--t1)]',
                          )}
                          title={`${s.health_score}/100`}
                        >
                          {s.health_score}/100
                        </span>
                        {scoreLines?.get(s.dealership_id) ? (
                          <p className="mt-1 max-w-[16rem] text-sn-xs font-normal leading-snug text-[color:var(--t2)]">
                            {scoreLines.get(s.dealership_id)}
                          </p>
                        ) : null}
                      </>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3.5 text-sn-base tabular-nums text-[color:var(--t1)]">
                    {s.trend_7d > 0 ? '+' : ''}
                    {s.trend_7d}
                  </TableCell>
                  <TableCell className="px-4 py-3.5 text-sn-base tabular-nums text-[color:var(--t1)]">
                    {Math.round(s.module_completion_pct)}%
                  </TableCell>
                  <TableCell className="px-4 py-3.5 text-sn-base tabular-nums text-[color:var(--t1)]">
                    {s.flagged_reps}
                  </TableCell>
                  <TableCell className="max-w-[11rem] px-4 py-3.5 text-sn-base text-[color:var(--t1)]">
                    <SnapshotManagerCell store={s} />
                  </TableCell>
                </AnimatedTableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <DataTablePagination
        currentPage={page}
        totalPages={pageCount}
        totalItems={total}
        itemsPerPage={pageSize}
        onPageChange={onPageChange}
        showWhenEmpty
        className={OWNER_TABLE_PAGINATION_CLASS}
      />
    </section>
  );
}

export function StoresSnapshotTab({
  stores,
  regions,
  storeTypes,
  onOpenStore,
}: {
  stores: StoreSnapshot[];
  regions?: string[];
  storeTypes?: string[];
  asOf?: string;
  onOpenStore: (dealershipId: string) => void;
}) {
  const [sort, setSort] = useState<StoreSortKey>('health');
  const [filters, setFilters] = useState<SnapshotFilters>(EMPTY_SNAPSHOT_FILTERS);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<StoreViewMode>('table');

  const healthCounts = useMemo(() => {
    const counts: Record<SnapshotHealthKey, number> = {
      red: 0,
      yellow: 0,
      green: 0,
      gathering: 0,
    };
    for (const s of stores) counts[snapshotHealthKey(s)] += 1;
    return counts;
  }, [stores]);

  const typeOptions = useMemo(
    () => uniqueSorted([...(storeTypes ?? []), ...stores.map((s) => s.store_type)]),
    [storeTypes, stores],
  );
  const regionOptions = useMemo(
    () => uniqueSorted([...(regions ?? []), ...stores.map((s) => s.region)]),
    [regions, stores],
  );
  const cityOptions = useMemo(() => {
    if (filters.regions.length === 0) return [];
    return uniqueSorted(
      stores.filter((s) => s.region && filters.regions.includes(s.region)).map((s) => s.city),
    );
  }, [stores, filters.regions]);
  const flaggedCount = useMemo(
    () => stores.filter((s) => s.flagged_reps > 0).length,
    [stores],
  );
  const scoreLines = useMemo(() => {
    const input: LocationScoreInput[] = stores.map((store) => ({
      id: store.dealership_id,
      name: store.dealership_name,
      score: store.health_score,
      trend7d: store.trend_7d,
      insufficient: Boolean(store.data_insufficient),
    }));
    const ranks = locationRiskRanks(input);
    const lines = new Map<string, string>();
    for (const location of input) lines.set(location.id, formatLocationScore(location, ranks));
    return lines;
  }, [stores]);

  useEffect(() => {
    if (filters.cities.length === 0) return;
    const allowed = new Set(cityOptions);
    const next = filters.cities.filter((c) => allowed.has(c));
    if (next.length !== filters.cities.length) {
      setFilters((prev) => ({ ...prev, cities: next }));
    }
  }, [cityOptions, filters.cities]);

  function handleFiltersChange(next: SnapshotFilters) {
    if (next.regions.length === 0 && next.cities.length > 0) {
      setFilters({ ...next, cities: [] });
      return;
    }
    setFilters(next);
  }

  const rows = useMemo(
    () => filterAndSortStores(stores, { sort, filters, query }),
    [stores, sort, filters, query],
  );

  const paged = usePeoplePagedRows(rows, PEOPLE_TABLE_PAGE_SIZE);

  const clearFilters = () => {
    setFilters(EMPTY_SNAPSHOT_FILTERS);
    setQuery('');
  };

  const emptyState =
    stores.length === 0 ? (
      <PeopleEmptyState
        icon={Building2}
        title="No rooftops to score yet"
        detail="Add a dealership to this group, then enroll reps in Hatch. Health scores fill in from live training, ramp, and coaching activity."
      />
    ) : (
      <PeopleEmptyState
        icon={Search}
        title="No stores match these filters"
        detail="Try another health band, region, or search. Clear filters to see the full portfolio again."
        action={
          <button
            type="button"
            onClick={clearFilters}
            className="text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
          >
            Clear filters
          </button>
        }
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SnapshotFiltersBar
          filters={filters}
          onChange={handleFiltersChange}
          healthCounts={healthCounts}
          typeOptions={typeOptions}
          regionOptions={regionOptions}
          cityOptions={cityOptions}
          flaggedCount={flaggedCount}
          className="min-w-0 shrink-0"
        />

        <label
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] border border-[color:var(--line2)]',
            'bg-[color:var(--s2)] px-3.5 py-2.5',
            'focus-within:border-[color:var(--blue)]/50',
          )}
        >
          <Search className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search store, city, manager…"
            className="w-full bg-transparent text-sn-base text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
            aria-label="Search stores"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-[color:var(--t3)] hover:text-[color:var(--t1)]"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </label>

        <div className="flex shrink-0 gap-1 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1">
          {(
            [
              ['health', 'Health'],
              ['completion', 'Modules'],
              ['name', 'A–Z'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSort(id)}
              className={cn(
                'rounded-[8px] px-3 py-1.5 text-sn-sm font-medium transition-colors',
                sort === id
                  ? 'bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className="inline-flex shrink-0 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1"
          role="group"
          aria-label="View mode"
        >
          <button
            type="button"
            onClick={() => setView('table')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-sn-xs font-medium transition-colors',
              view === 'table'
                ? 'bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]'
                : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
            aria-pressed={view === 'table'}
          >
            <List className="size-3.5" aria-hidden />
            Table
          </button>
          <button
            type="button"
            onClick={() => setView('grid')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-sn-xs font-medium transition-colors',
              view === 'grid'
                ? 'bg-[color:var(--sn-nav-active-bg)] text-[color:var(--sn-nav-active-fg)]'
                : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
            aria-pressed={view === 'grid'}
          >
            <LayoutGrid className="size-3.5" aria-hidden />
            Grid
          </button>
        </div>
      </div>

      {view === 'table' ? (
        <StoresTable
          rows={paged.slice}
          onOpenStore={onOpenStore}
          empty={emptyState}
          page={paged.page}
          pageCount={paged.totalPages}
          total={paged.totalItems}
          pageSize={paged.pageSize}
          onPageChange={paged.setPage}
          scoreLines={scoreLines}
        />
      ) : (
        <section className={OWNER_TABLE_SHELL_CLASS}>
          <div className={cn(PEOPLE_TABLE_BODY_CLASS, 'p-3')}>
            {paged.totalItems === 0 ? (
              emptyState
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {paged.slice.map((s, i) => (
                  <StoreSnapshotCard
                    key={s.dealership_id}
                    store={s}
                    index={i}
                    scoreLine={scoreLines.get(s.dealership_id)}
                    onOpen={() => onOpenStore(s.dealership_id)}
                  />
                ))}
              </div>
            )}
          </div>
          <DataTablePagination
            currentPage={paged.page}
            totalPages={paged.totalPages}
            totalItems={paged.totalItems}
            itemsPerPage={paged.pageSize}
            onPageChange={paged.setPage}
            showWhenEmpty
            className={OWNER_TABLE_PAGINATION_CLASS}
          />
        </section>
      )}
    </div>
  );
}
