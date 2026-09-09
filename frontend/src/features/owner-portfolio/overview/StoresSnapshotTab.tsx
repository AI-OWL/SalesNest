'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, List, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StoreSnapshot } from '@/features/owner-portfolio/api';
import { A_META } from '@/components/analytics/analyticsUi';
import { SETTINGS_INPUT_CLASS } from '@/components/settings/settingsFormTokens';
import { Switch } from '@/components/ui/switch';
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

const selectClass = cn(SETTINGS_INPUT_CLASS, 'w-full min-w-0 py-2 sm:w-auto sm:min-w-[9.5rem]');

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
      className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t2)]"
      role="status"
      aria-label="Portfolio summary"
    >
      <span className="font-semibold tabular-nums text-[color:var(--t1)]">
        {stores.length} store{stores.length !== 1 ? 's' : ''}
      </span>
      <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
        <span>
          <span className="text-[color:var(--t3)]">Good </span>
          <span className="font-medium text-[color:var(--t1)]">{green}</span>
        </span>
        <span>
          <span className="text-[color:var(--t3)]">Watch </span>
          <span className="font-medium text-[color:var(--t1)]">{yellow}</span>
        </span>
        <span>
          <span className="text-[color:var(--t3)]">At risk </span>
          <span className="font-medium text-[color:var(--t1)]">{red}</span>
        </span>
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
    <div className="overflow-x-auto rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
      <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-[color:var(--line2)] text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
            <th className="px-4 py-3">Store</th>
            <th className="px-3 py-3">Health</th>
            <th className="px-3 py-3">7-day</th>
            <th className="px-3 py-3">vs target</th>
            <th className="px-3 py-3">Flagged</th>
            <th className="px-3 py-3">Manager</th>
            <th className="px-4 py-3 text-right">MTD</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr
              key={s.dealership_id}
              className="cursor-pointer border-b border-[color:var(--line2)] transition-colors hover:bg-[color:var(--s3)]"
              onClick={() => onOpenStore(s.dealership_id)}
            >
              <td className="px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium text-[color:var(--t1)]">{s.dealership_name}</p>
                  <p className="truncate text-[11px] text-[color:var(--t3)]">
                    {[s.city, s.region].filter(Boolean).join(', ') || s.region}
                  </p>
                </div>
              </td>
              <td className="px-3 py-3">
                {s.data_insufficient ? (
                  <span className="text-[color:var(--t3)]">—</span>
                ) : (
                  <span
                    className={cn(
                      'font-semibold tabular-nums',
                      s.health_score < 50 ? 'text-[color:var(--r)]' : 'text-[color:var(--t1)]',
                    )}
                  >
                    {s.health_score}
                  </span>
                )}
              </td>
              <td className="px-3 py-3 tabular-nums text-[color:var(--t2)]">
                {s.trend_7d > 0 ? '+' : ''}
                {s.trend_7d}
              </td>
              <td className="px-3 py-3 tabular-nums text-[color:var(--t1)]">
                {Math.round(s.revenue_vs_target_pct)}%
              </td>
              <td className="px-3 py-3 tabular-nums text-[color:var(--t2)]">{s.flagged_reps}</td>
              <td className="max-w-[10rem] truncate px-3 py-3 text-[color:var(--t2)]">
                {s.manager_name || '—'}
              </td>
              <td className="px-4 py-3 text-right tabular-nums text-[color:var(--t1)]">
                {formatUsdCompact(s.revenue_mtd)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
  const [view, setView] = useState<StoreViewMode>('grid');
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
    <div className="space-y-4">
      <SummaryStrip
        stores={stores}
        revenueVsTargetPct={revenueVsTargetPct}
        asOf={asOf}
      />

      {/* Toolbar sits in normal flow — never sticky over cards */}
      <div className="space-y-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-3 sm:px-4">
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
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as StoreSortKey)}
              className={selectClass}
              aria-label="Sort by"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  Sort: {s.label}
                </option>
              ))}
            </select>

            <div
              className="inline-flex rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] p-0.5"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => setView('grid')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium',
                  view === 'grid'
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                    : 'text-[color:var(--t2)]',
                )}
                aria-pressed={view === 'grid'}
              >
                <LayoutGrid className="size-3.5" aria-hidden />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setView('table')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium',
                  view === 'table'
                    ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-sm'
                    : 'text-[color:var(--t2)]',
                )}
                aria-pressed={view === 'table'}
              >
                <List className="size-3.5" aria-hidden />
                Table
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              State / region
            </span>
            <select
              value={region}
              onChange={(e) => {
                setRegion(e.target.value);
                setCity('all');
              }}
              className={selectClass}
            >
              <option value="all">All regions ({regions.length})</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              City
            </span>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={selectClass}
              disabled={cities.length === 0}
            >
              <option value="all">
                {cities.length ? `All cities (${cities.length})` : 'No cities'}
              </option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Health band
            </span>
            <select
              value={healthBand}
              onChange={(e) => setHealthBand(e.target.value)}
              className={selectClass}
            >
              <option value="all">All bands</option>
              <option value="red">At risk (&lt;50)</option>
              <option value="yellow">Watch (50–74)</option>
              <option value="green">Good (75+)</option>
              <option value="gathering">Gathering data</option>
            </select>
          </label>

          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Store type
            </span>
            <select
              value={storeType}
              onChange={(e) => setStoreType(e.target.value)}
              className={selectClass}
              disabled={storeTypes.length === 0}
            >
              <option value="all">
                {storeTypes.length ? 'All types' : 'No types set'}
              </option>
              {storeTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-[color:var(--line2)] pt-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-[color:var(--t2)]">
            <Switch checked={flaggedOnly} onCheckedChange={setFlaggedOnly} />
            Flagged stores only
          </label>
          {activeFilters > 0 ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            >
              <X className="size-3.5" aria-hidden />
              Clear {activeFilters} filter{activeFilters !== 1 ? 's' : ''}
            </button>
          ) : null}
          <p className="ml-auto text-[12px] text-[color:var(--t3)]">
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
