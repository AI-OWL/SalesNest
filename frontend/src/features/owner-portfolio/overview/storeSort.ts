/** Client-side sort / filter helpers for All Stores Snapshot. */

import type { StoreSnapshot } from '@/features/owner-portfolio/api';

export type StoreSortKey = 'health' | 'completion' | 'name';

export type StoreViewMode = 'grid' | 'table';

export type SnapshotHealthKey = 'red' | 'yellow' | 'green' | 'gathering';

export type SnapshotFilters = {
  health: SnapshotHealthKey[];
  types: string[];
  regions: string[];
  cities: string[];
  flagged: boolean;
};

export const EMPTY_SNAPSHOT_FILTERS: SnapshotFilters = {
  health: [],
  types: [],
  regions: [],
  cities: [],
  flagged: false,
};

export const SNAPSHOT_HEALTH_ORDER: SnapshotHealthKey[] = [
  'red',
  'yellow',
  'green',
  'gathering',
];

export function snapshotHealthLabel(key: SnapshotHealthKey): string {
  switch (key) {
    case 'red':
      return 'At risk';
    case 'yellow':
      return 'Watch';
    case 'green':
      return 'Good';
    case 'gathering':
      return 'Gathering data';
  }
}

/** One short line for snapshot table/cards — not the long portfolio score paragraph. */
export function snapshotHealthSubline(
  store: StoreSnapshot,
  rank?: { rank: number; of: number } | null,
): string {
  if (store.data_insufficient) return 'Gathering data';
  const label = snapshotHealthLabel(snapshotHealthKey(store));
  if (!rank || rank.of <= 1) return label;
  if (rank.rank === 1) return `${label} · needs attention first`;
  if (rank.rank === rank.of) return `${label} · strongest`;
  return label;
}

/** Advanced filters only (health bands use SnapshotHealthPills). */
export function countActiveSnapshotFilters(filters: SnapshotFilters): number {
  return (
    filters.types.length +
    filters.regions.length +
    filters.cities.length +
    (filters.flagged ? 1 : 0)
  );
}

export function snapshotHealthKey(s: StoreSnapshot): SnapshotHealthKey {
  if (s.data_insufficient) return 'gathering';
  if (s.health_band === 'red') return 'red';
  if (s.health_band === 'yellow') return 'yellow';
  return 'green';
}

export function healthTone(band: string): 'red' | 'amber' | 'green' {
  if (band === 'red') return 'red';
  if (band === 'yellow') return 'amber';
  return 'green';
}

/** Seven daily points ending at current health; slope from `trend_7d`. */
export function healthScoreTrendSeries(end: number, trend7d: number): number[] {
  const start = Math.max(0, Math.min(100, end - trend7d));
  const n = 7;
  return Array.from({ length: n }, (_, i) =>
    Math.round(start + ((end - start) * i) / (n - 1)),
  );
}

export function storeHealthTrendSeries(store: StoreSnapshot): number[] {
  if (store.data_insufficient) return [];
  return healthScoreTrendSeries(store.health_score, store.trend_7d);
}

export function healthTrendStroke(delta: number): string {
  if (delta > 0) return 'var(--g)';
  if (delta < 0) return 'var(--r)';
  return 'var(--t3)';
}

export function accentBarClass(_band: string): string {
  return 'bg-[color:var(--line2)]';
}

export function formatAsOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Data as of n/a';
  return `Data as of ${d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
}

export function inviteManagerHref(dealershipId: string): string {
  return `/owner/managers?invite=1&store=${encodeURIComponent(dealershipId)}`;
}

export function managerInitials(name: string | null | undefined): string {
  if (!name?.trim()) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function filterAndSortStores(
  stores: StoreSnapshot[],
  {
    sort,
    filters,
    query,
  }: {
    sort: StoreSortKey;
    filters: SnapshotFilters;
    query: string;
  },
): StoreSnapshot[] {
  const q = query.trim().toLowerCase();
  let rows = stores.filter((s) => {
    const health = snapshotHealthKey(s);
    if (filters.health.length && !filters.health.includes(health)) return false;
    if (filters.types.length && !filters.types.includes(s.store_type || '')) return false;
    if (filters.regions.length && !filters.regions.includes(s.region)) return false;
    if (filters.cities.length && !filters.cities.includes(s.city || '')) return false;
    if (filters.flagged && s.flagged_reps <= 0) return false;
    if (!q) return true;
    return (
      s.dealership_name.toLowerCase().includes(q) ||
      s.brand.toLowerCase().includes(q) ||
      (s.store_type || '').toLowerCase().includes(q) ||
      s.region.toLowerCase().includes(q) ||
      (s.city || '').toLowerCase().includes(q) ||
      (s.manager_name || '').toLowerCase().includes(q)
    );
  });

  rows = [...rows];
  switch (sort) {
    case 'name':
      rows.sort((a, b) => a.dealership_name.localeCompare(b.dealership_name));
      break;
    case 'completion':
      rows.sort((a, b) => a.module_completion_pct - b.module_completion_pct);
      break;
    case 'health':
    default:
      rows.sort((a, b) => {
        if (a.data_insufficient !== b.data_insufficient) {
          return a.data_insufficient ? 1 : -1;
        }
        return a.health_score - b.health_score;
      });
      break;
  }
  return rows;
}
