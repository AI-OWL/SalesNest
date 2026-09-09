/** Client-side sort / filter helpers for All Stores Snapshot. */

import type { StoreSnapshot } from '@/features/owner-portfolio/api';

export type StoreSortKey =
  | 'health'
  | 'revenue'
  | 'region'
  | 'name'
  | 'improved'
  | 'declined';

export type StoreViewMode = 'grid' | 'table';

export function formatUsdCompact(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1000)}k`;
  return `$${Math.round(n)}`;
}

export function formatUsdExact(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n);
}

export function healthTone(band: string): 'red' | 'amber' | 'green' {
  if (band === 'red') return 'red';
  if (band === 'yellow') return 'amber';
  return 'green';
}

export function accentBarClass(_band: string): string {
  return 'bg-[color:var(--line2)]';
}

export function formatAsOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Data as of —';
  return `Data as of ${d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })}`;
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
    region,
    city,
    storeType,
    healthBand,
    query,
    flaggedOnly,
  }: {
    sort: StoreSortKey;
    region: string | 'all';
    city?: string | 'all';
    storeType: string | 'all';
    healthBand?: string | 'all';
    query: string;
    flaggedOnly: boolean;
  },
): StoreSnapshot[] {
  const q = query.trim().toLowerCase();
  let rows = stores.filter((s) => {
    if (region !== 'all' && s.region !== region) return false;
    if (city && city !== 'all' && (s.city || '') !== city) return false;
    if (storeType !== 'all' && (s.store_type || '') !== storeType) return false;
    if (healthBand && healthBand !== 'all') {
      if (healthBand === 'gathering') {
        if (!s.data_insufficient) return false;
      } else if (s.data_insufficient || s.health_band !== healthBand) {
        return false;
      }
    }
    if (flaggedOnly && s.flagged_reps <= 0 && s.health_band !== 'red') return false;
    if (!q) return true;
    return (
      s.dealership_name.toLowerCase().includes(q) ||
      s.brand.toLowerCase().includes(q) ||
      s.region.toLowerCase().includes(q) ||
      (s.city || '').toLowerCase().includes(q) ||
      (s.manager_name || '').toLowerCase().includes(q)
    );
  });

  rows = [...rows];
  switch (sort) {
    case 'revenue':
      rows.sort((a, b) => b.revenue_vs_target_pct - a.revenue_vs_target_pct);
      break;
    case 'region':
      rows.sort(
        (a, b) =>
          a.region.localeCompare(b.region) || a.dealership_name.localeCompare(b.dealership_name),
      );
      break;
    case 'name':
      rows.sort((a, b) => a.dealership_name.localeCompare(b.dealership_name));
      break;
    case 'improved':
      rows.sort((a, b) => b.trend_7d - a.trend_7d);
      break;
    case 'declined':
      rows.sort((a, b) => a.trend_7d - b.trend_7d);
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
