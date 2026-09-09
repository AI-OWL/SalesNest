'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, List, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import { A_META } from '@/components/analytics/analyticsUi';
import { SETTINGS_INPUT_CLASS } from '@/components/settings/settingsFormTokens';
import { Switch } from '@/components/ui/switch';
import {
  AnimatedTableRow,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import { StoreSnapshotCard } from './StoreSnapshotCard';
import {
  filterAndSortStores,
  formatAsOf,
  formatUsdCompact,
  type StoreSortKey,
  type StoreViewMode,
} from './storeSort';

/** 4 rows × 3 columns on desktop grid. */
const PAGE_SIZE = 12;

const SORTS: { key: StoreSortKey; label: string }[] = [
  { key: 'health', label: 'Health Score' },
  { key: 'revenue', label: 'Revenue' },
  { key: 'region', label: 'Region' },
  { key: 'name', label: 'Alphabetical' },
  { key: 'improved', label: 'Most Improved' },
  { key: 'declined', label: 'Most Declined' },
];

function SummaryStrip({
  stores,
  revenueVsTargetPct,
  asOf,
}: {
  stores: StoreSnapshot[];
  revenueVsTargetPct: number;
  asOf: string;
}) {
  const green = stores.filter((s) => s.health_band === 'green' && !s.data_insufficient).length;
  const yellow = stores.filter((s) => s.health_band === 'yellow' && !s.data_insufficient).length;
  const red = stores.filter((s) => s.health_band === 'red' && !s.data_insufficient).length;

  return (
    <div
      className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px] text-[color:var(--t2)]"
      role="status"
      aria-label="Portfolio summary"
    >
      <span className="font-semibold tabular-nums text-[color:var(--t1)]">
        {stores.length} store{stores.length !== 1 ? 's' : ''}
      </span>
      <span className="text-[color:var(--line2)]" aria-hidden>
        ·
      </span>
      <span className="tabular-nums">
        <span className="text-[color:var(--t3)]">Good </span>
        <span className="font-medium text-[color:var(--t1)]">{green}</span>
        <span className="mx-2 text-[color:var(--line2)]" aria-hidden>
          ·
        </span>
        <span className="text-[color:var(--t3)]">Watch </span>
        <span className="font-medium text-[color:var(--t1)]">{yellow}</span>
        <span className="mx-2 text-[color:var(--line2)]" aria-hidden>
          ·
        </span>
        <span className="text-[color:var(--t3)]">At risk </span>
        <span className="font-medium text-[color:var(--t1)]">{red}</span>
      </span>
      <span className="text-[color:var(--line2)]" aria-hidden>
        ·
      </span>
      <span>
        Revenue{' '}
        <span className="font-semibold tabular-nums text-[color:var(--t1)]">
          {Math.round(revenueVsTargetPct)}%
        </span>{' '}
        of target
      </span>
      <span className="ml-auto text-[12px] text-[color:var(--t3)]">{formatAsOf(asOf)}</span>
    </div>
  );
}

function StoresTable({
  rows,
  onOpenStore,
}: {
  rows: StoreSnapshot[];
  onOpenStore: (id: string) => void;
}) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]">
      <Table containerClassName="overflow-visible">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-12 min-w-[150px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
              Store
            </TableHead>
            <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
              Health
            </TableHead>
            <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
              7-day
            </TableHead>
            <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
              vs target
            </TableHead>
            <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
              Flagged
            </TableHead>
            <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
              Manager
            </TableHead>
            <TableHead className="h-12 px-4 text-right text-[13px] font-semibold text-[color:var(--t1)]">
              MTD
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((s, index) => (
            <AnimatedTableRow
              key={s.dealership_id}
              index={index}
              className="cursor-pointer"
              onClick={() => onOpenStore(s.dealership_id)}
            >
              <TableCell className="px-4 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-[color:var(--t1)]">
                    {s.dealership_name}
                  </p>
                  <p className="mt-0.5 truncate text-[13px] text-[color:var(--t1)]/75">
                    {[s.city, s.region].filter(Boolean).join(', ') || s.region}
                  </p>
                </div>
              </TableCell>
              <TableCell className="px-4 py-3.5">
                {s.data_insufficient ? (
                  <span className="text-[color:var(--t3)]">—</span>
                ) : (
                  <span
                    className={cn(
                      'text-[15px] font-semibold tabular-nums',
                      s.health_score < 50 ? 'text-[color:var(--r)]' : 'text-[color:var(--t1)]',
                    )}
                  >
                    {s.health_score}
                  </span>
                )}
              </TableCell>
              <TableCell className="px-4 py-3.5 text-[15px] tabular-nums text-[color:var(--t1)]">
                {s.trend_7d > 0 ? '+' : ''}
                {s.trend_7d}
              </TableCell>
              <TableCell className="px-4 py-3.5 text-[15px] tabular-nums text-[color:var(--t1)]">
                {Math.round(s.revenue_vs_target_pct)}%
              </TableCell>
              <TableCell className="px-4 py-3.5 text-[15px] tabular-nums text-[color:var(--t1)]">
                {s.flagged_reps}
              </TableCell>
              <TableCell className="max-w-[10rem] truncate px-4 py-3.5 text-[15px] text-[color:var(--t1)]">
                {s.manager_name || '—'}
              </TableCell>
              <TableCell className="px-4 py-3.5 text-right text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                {formatUsdCompact(s.revenue_mtd)}
              </TableCell>
            </AnimatedTableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPageChange: (p: number) => void;
}) {
  if (pageCount <= 1) return null;
  const from = page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
      <p className="text-[12px] text-[color:var(--t3)]">
        Showing {from}–{to} of {total}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page === 0}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t2)] disabled:opacity-40 hover:text-[color:var(--t1)]"
        >
          <ChevronLeft className="size-3.5" aria-hidden />
          Prev
        </button>
        <span className="text-[12px] tabular-nums text-[color:var(--t3)]">
          {page + 1} / {pageCount}
        </span>
        <button
          type="button"
          disabled={page >= pageCount - 1}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t2)] disabled:opacity-40 hover:text-[color:var(--t1)]"
        >
          Next
          <ChevronRight className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function StoresSnapshotTab({
  stores,
  regions,
  storeTypes,
  revenueVsTargetPct,
  asOf,
  onOpenStore,
}: {
  stores: StoreSnapshot[];
  regions: string[];
  storeTypes: string[];
  revenueVsTargetPct: number;
  asOf: string;
  onOpenStore: (dealershipId: string) => void;
}) {
  const [sort, setSort] = useState<StoreSortKey>('health');
  const [region, setRegion] = useState<string | 'all'>('all');
  const [city, setCity] = useState<string | 'all'>('all');
  const [storeType, setStoreType] = useState<string | 'all'>('all');
  const [healthBand, setHealthBand] = useState<string | 'all'>('all');
  const [query, setQuery] = useState('');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [view, setView] = useState<StoreViewMode>('table');
  const [page, setPage] = useState(0);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const s of stores) {
      if (region !== 'all' && s.region !== region) continue;
      if (s.city?.trim()) set.add(s.city.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [stores, region]);

  useEffect(() => {
    if (city !== 'all' && !cities.includes(city)) setCity('all');
  }, [cities, city]);

  const rows = useMemo(
    () =>
      filterAndSortStores(stores, {
        sort,
        region,
        city,
        storeType,
        healthBand,
        query,
        flaggedOnly,
      }),
    [stores, sort, region, city, storeType, healthBand, query, flaggedOnly],
  );

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));

  useEffect(() => {
    setPage(0);
  }, [sort, region, city, storeType, healthBand, query, flaggedOnly, view]);

  useEffect(() => {
    if (page > pageCount - 1) setPage(Math.max(0, pageCount - 1));
  }, [page, pageCount]);

  const pageRows = rows.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  const activeFilters =
    (region !== 'all' ? 1 : 0) +
    (city !== 'all' ? 1 : 0) +
    (storeType !== 'all' ? 1 : 0) +
    (healthBand !== 'all' ? 1 : 0) +
    (flaggedOnly ? 1 : 0) +
    (query.trim() ? 1 : 0);

  const clearFilters = () => {
    setRegion('all');
    setCity('all');
    setStoreType('all');
    setHealthBand('all');
    setFlaggedOnly(false);
    setQuery('');
  };

  return (
    <div className="space-y-5">
      <SummaryStrip
        stores={stores}
        revenueVsTargetPct={revenueVsTargetPct}
        asOf={asOf}
      />

      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
              aria-hidden
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search store, city, manager…"
              className={cn(SETTINGS_INPUT_CLASS, 'pl-9')}
              aria-label="Search stores"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <OwnerSelect
              value={sort}
              onValueChange={(v) => setSort(v as StoreSortKey)}
              options={SORTS.map((s) => ({ value: s.key, label: `Sort: ${s.label}` }))}
              ariaLabel="Sort by"
              size="sm"
              className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem]"
              searchPlaceholder={false}
            />

            <div
              className="inline-flex rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => setView('table')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition-colors',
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
                  'inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition-colors',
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
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[8.5rem] flex-1 flex-col gap-1 sm:flex-none">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Region
            </span>
            <OwnerSelect
              value={region}
              onValueChange={(v) => {
                setRegion(v);
                setCity('all');
              }}
              options={[
                { value: 'all', label: `All (${regions.length})` },
                ...regions.map((r) => ({ value: r, label: r })),
              ]}
              size="sm"
              className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem]"
            />
          </label>

          <label className="flex min-w-[8.5rem] flex-1 flex-col gap-1 sm:flex-none">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              City
            </span>
            <OwnerSelect
              value={city}
              onValueChange={setCity}
              options={[
                {
                  value: 'all',
                  label: cities.length ? `All (${cities.length})` : 'No cities',
                },
                ...cities.map((c) => ({ value: c, label: c })),
              ]}
              size="sm"
              className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem]"
              disabled={cities.length === 0}
            />
          </label>

          <label className="flex min-w-[8.5rem] flex-1 flex-col gap-1 sm:flex-none">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Health
            </span>
            <OwnerSelect
              value={healthBand}
              onValueChange={setHealthBand}
              options={[
                { value: 'all', label: 'All bands' },
                { value: 'red', label: 'At risk (<50)' },
                { value: 'yellow', label: 'Watch (50–74)' },
                { value: 'green', label: 'Good (75+)' },
                { value: 'gathering', label: 'Gathering data' },
              ]}
              size="sm"
              className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem]"
              searchPlaceholder={false}
            />
          </label>

          <label className="flex min-w-[8.5rem] flex-1 flex-col gap-1 sm:flex-none">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Type
            </span>
            <OwnerSelect
              value={storeType}
              onValueChange={setStoreType}
              options={[
                {
                  value: 'all',
                  label: storeTypes.length ? 'All types' : 'No types set',
                },
                ...storeTypes.map((t) => ({ value: t, label: t })),
              ]}
              size="sm"
              className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem]"
              disabled={storeTypes.length === 0}
            />
          </label>

          <label className="mb-1.5 inline-flex cursor-pointer items-center gap-2 px-1 text-[12px] text-[color:var(--t2)]">
            <Switch checked={flaggedOnly} onCheckedChange={setFlaggedOnly} />
            Flagged only
          </label>

          {activeFilters > 0 ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mb-1.5 inline-flex items-center gap-1 px-1 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
            >
              <X className="size-3.5" aria-hidden />
              Clear
            </button>
          ) : null}

          <p className="mb-2 ml-auto text-[12px] text-[color:var(--t3)]">
            {rows.length} match{rows.length !== 1 ? 'es' : ''}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className={A_META}>No stores match these filters.</p>
      ) : view === 'table' ? (
        <>
          <StoresTable rows={pageRows} onOpenStore={onOpenStore} />
          <Pagination
            page={page}
            pageCount={pageCount}
            total={rows.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {pageRows.map((s, i) => (
              <StoreSnapshotCard
                key={s.dealership_id}
                store={s}
                index={i}
                onOpen={() => onOpenStore(s.dealership_id)}
              />
            ))}
          </div>
          <Pagination
            page={page}
            pageCount={pageCount}
            total={rows.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
