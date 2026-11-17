'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Building2, LayoutGrid, List, Search, UserPlus, X } from 'lucide-react';
import { locationRiskRanks, type LocationScoreInput } from '@/lib/wording';
import { cn } from '@/lib/utils';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import { TrendSparkline } from '@/components/analytics/analyticsUi';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/animated-table';
import {
  OWNER_TABLE_PAGINATION_CLASS,
  OWNER_TABLE_SHELL_CLASS,
  PEOPLE_TABLE_BODY_CLASS,
  PEOPLE_TABLE_PAGE_SIZE,
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  TeamTableHeadRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { SnapshotFiltersBar } from './SnapshotFiltersBar';
import { SnapshotHealthPills } from './SnapshotHealthPills';
import {
  SnapshotHealthBadge,
  SnapshotModuleBar,
  StoreSnapshotCard,
} from './StoreSnapshotCard';
import { OWNER_TABLE_EMPTY } from '@/features/owner-portfolio/ownerKpiDisplay';
import {
  EMPTY_SNAPSHOT_FILTERS,
  filterAndSortStores,
  healthTrendStroke,
  snapshotHealthKey,
  snapshotHealthSubline,
  storeHealthTrendSeries,
  type SnapshotFilters,
  type SnapshotHealthKey,
  type StoreSortKey,
  type StoreViewMode,
  inviteManagerHref,
} from './storeSort';

function SnapshotDash() {
  return <span className="text-sn-sm text-[color:var(--t3)]">{OWNER_TABLE_EMPTY}</span>;
}

const SNAPSHOT_TABLE_PAGINATION_CLASS = cn(OWNER_TABLE_PAGINATION_CLASS, 'px-4 pb-1 pt-3');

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

function SnapshotTrendCell({ store }: { store: StoreSnapshot }) {
  if (store.data_insufficient) {
    return <SnapshotDash />;
  }
  const series = storeHealthTrendSeries(store);
  const delta = store.trend_7d;
  const deltaLabel =
    delta > 0 ? `+${delta}` : delta < 0 ? String(delta) : '0';
  const deltaTone =
    delta > 0
      ? 'text-[color:var(--g)]'
      : delta < 0
        ? 'text-[color:var(--r)]'
        : 'text-[color:var(--t3)]';

  return (
    <div
      className="flex min-w-[5.5rem] flex-col gap-1"
      aria-label={`Health trend last 7 days ${deltaLabel} points`}
    >
      <TrendSparkline values={series} stroke={healthTrendStroke(delta)} className="w-[80px]" />
      <span className={cn('text-sn-xs font-semibold tabular-nums', deltaTone)}>
        {deltaLabel}
        <span className="ml-1 font-medium text-[color:var(--t3)]">7d</span>
      </span>
    </div>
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
  healthRanks,
}: {
  rows: StoreSnapshot[];
  onOpenStore: (id: string) => void;
  healthRanks: Map<string, { rank: number; of: number }>;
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
        <Table containerClassName="overflow-visible" className="min-w-[840px] text-left">
          <TableHeader>
            <TeamTableHeadRow>
              <TeamTableHeadCell className="min-w-[11rem]">Store</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[7.5rem]">Health</TeamTableHeadCell>
              <TeamTableHeadCell className="min-w-[6.5rem]">Trend</TeamTableHeadCell>
              <TeamTableHeadCell className="min-w-[8.5rem]">Modules</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[5rem]">Flagged</TeamTableHeadCell>
              <TeamTableHeadCell className="min-w-[9rem]">Manager</TeamTableHeadCell>
            </TeamTableHeadRow>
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
                <TeamTableDataRow
                  key={s.dealership_id}
                  index={index}
                  className="cursor-pointer"
                  onClick={() => onOpenStore(s.dealership_id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenStore(s.dealership_id);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Open report for ${s.dealership_name}`}
                >
                  <TeamTableCell compact>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[color:var(--t1)]">
                        {s.dealership_name}
                      </p>
                      <p className="mt-0.5 truncate text-sn-xs text-[color:var(--t2)]">
                        {[s.brand?.trim(), s.city, s.region].filter(Boolean).join(' · ') ||
                          OWNER_TABLE_EMPTY}
                      </p>
                    </div>
                  </TeamTableCell>
                  <TeamTableCell compact>
                    {s.data_insufficient ? (
                      <div className="flex flex-col gap-1">
                        <SnapshotDash />
                        <span className="text-sn-xs text-[color:var(--t2)]">Gathering data</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-start gap-1">
                        <SnapshotHealthBadge score={s.health_score} compact />
                        <span className="text-sn-xs font-medium text-[color:var(--t2)]">
                          {snapshotHealthSubline(s, healthRanks.get(s.dealership_id))}
                        </span>
                      </div>
                    )}
                  </TeamTableCell>
                  <TeamTableCell compact>
                    <SnapshotTrendCell store={s} />
                  </TeamTableCell>
                  <TeamTableCell compact>
                    {s.data_insufficient ? (
                      <SnapshotDash />
                    ) : (
                      <div className="flex min-w-[7rem] items-center gap-2">
                        <SnapshotModuleBar pct={s.module_completion_pct} className="min-w-0 flex-1" />
                        <span className="shrink-0 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
                          {Math.round(s.module_completion_pct)}%
                        </span>
                      </div>
                    )}
                  </TeamTableCell>
                  <TeamTableCell compact className="tabular-nums">
                    {s.data_insufficient || s.flagged_reps <= 0 ? (
                      <SnapshotDash />
                    ) : (
                      <span
                        className="inline-flex min-w-[1.75rem] justify-center rounded-md bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] px-1.5 py-0.5 text-sn-sm font-semibold text-[color:var(--r)]"
                      >
                        {s.flagged_reps}
                      </span>
                    )}
                  </TeamTableCell>
                  <TeamTableCell compact className="max-w-[11rem]">
                    <SnapshotManagerCell store={s} />
                  </TeamTableCell>
                </TeamTableDataRow>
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
        className={SNAPSHOT_TABLE_PAGINATION_CLASS}
      />
    </section>
  );
}

export function StoresSnapshotTab({
  stores,
  regions,
  storeTypes,
  onOpenStore,
  showHealthFilterPills = true,
}: {
  stores: StoreSnapshot[];
  regions?: string[];
  storeTypes?: string[];
  asOf?: string;
  onOpenStore: (dealershipId: string) => void;
  /** When false, toolbar matches portfolio catalog (search + sort only). */
  showHealthFilterPills?: boolean;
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
  const healthRanks = useMemo(() => {
    const input: LocationScoreInput[] = stores.map((store) => ({
      id: store.dealership_id,
      name: store.dealership_name,
      score: store.health_score,
      trend7d: store.trend_7d,
      insufficient: Boolean(store.data_insufficient),
    }));
    return locationRiskRanks(input);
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
      {showHealthFilterPills ? (
        <SnapshotHealthPills
          filters={filters}
          onChange={handleFiltersChange}
          healthCounts={healthCounts}
        />
      ) : null}

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        {showHealthFilterPills ? (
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
        ) : null}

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
            placeholder={showHealthFilterPills ? 'Search store, city, manager…' : 'Find a store'}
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
              ['name', 'A to Z'],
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
          healthRanks={healthRanks}
        />
      ) : (
        <div className="space-y-4">
          {paged.totalItems === 0 ? (
            emptyState
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {paged.slice.map((s, i) => (
                <StoreSnapshotCard
                  key={s.dealership_id}
                  store={s}
                  index={i}
                  healthSubline={snapshotHealthSubline(s, healthRanks.get(s.dealership_id))}
                  onOpen={() => onOpenStore(s.dealership_id)}
                />
              ))}
            </div>
          )}
          <DataTablePagination
            currentPage={paged.page}
            totalPages={paged.totalPages}
            totalItems={paged.totalItems}
            itemsPerPage={paged.pageSize}
            onPageChange={paged.setPage}
            showWhenEmpty
            className={SNAPSHOT_TABLE_PAGINATION_CLASS}
          />
        </div>
      )}
    </div>
  );
}
