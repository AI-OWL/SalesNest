import type { PortfolioRisk, StoreSnapshot } from '@/features/owner-portfolio/api';
import type { OwnerKpiGroup, OwnerKpiListItem } from '@/features/owner-portfolio/ownerKpiTypes';
import { shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';

export type PortfolioKpiKind = 'on_fire' | 'watch' | 'risk_impact';

export type PortfolioHealthTotals = {
  onFire: number;
  watch: number;
  healthy: number;
  gathering: number;
  rooftops: number;
  openRisks: number;
  avgHealth: number | null;
  flaggedReps: number;
};

export function bucketPortfolioStores(stores: StoreSnapshot[]) {
  const ready = stores.filter((s) => !s.data_insufficient);
  return {
    onFire: ready.filter((s) => s.health_band === 'red'),
    watch: ready.filter((s) => s.health_band === 'yellow'),
    healthy: ready.filter((s) => s.health_band === 'green'),
    gathering: stores.filter((s) => s.data_insufficient),
  };
}

export function computePortfolioHealthTotals(
  stores: StoreSnapshot[],
  risks: PortfolioRisk[],
  counts?: { onFire: number; watch: number; healthy: number },
): PortfolioHealthTotals {
  const buckets = bucketPortfolioStores(stores);
  const scored = stores.filter((s) => !s.data_insufficient);
  const healthSum = scored.reduce((n, s) => n + s.health_score, 0);
  const flaggedReps = stores.reduce((n, s) => n + (s.flagged_reps ?? 0), 0);
  const openRisks = risks.filter((r) => r.status !== 'resolved');

  return {
    onFire: counts?.onFire ?? buckets.onFire.length,
    watch: counts?.watch ?? buckets.watch.length,
    healthy: counts?.healthy ?? buckets.healthy.length,
    gathering: buckets.gathering.length,
    rooftops: stores.length,
    openRisks: openRisks.length,
    avgHealth: scored.length > 0 ? Math.round(healthSum / scored.length) : null,
    flaggedReps,
  };
}

function bandBadge(store: StoreSnapshot): string {
  if (store.data_insufficient) return 'New';
  if (store.health_band === 'red') return 'On fire';
  if (store.health_band === 'yellow') return 'Watch';
  if (store.health_band === 'green') return 'Healthy';
  return 'Watch';
}

function storeSubline(s: StoreSnapshot): string {
  return [s.brand?.trim(), s.region?.trim(), s.city?.trim()].filter(Boolean).join(' · ');
}

function storeChips(s: StoreSnapshot): string[] {
  const chips: string[] = [];
  if (!s.data_insufficient) {
    chips.push(`Health ${s.health_score}`);
    chips.push(`${s.module_completion_pct}% mod`);
    if (s.flagged_reps > 0) chips.push(`${s.flagged_reps} flagged`);
    if (s.trend_7d !== 0) {
      const sign = s.trend_7d > 0 ? '+' : '';
      chips.push(`${sign}${s.trend_7d} 7d`);
    }
  } else {
    chips.push('Gathering data');
  }
  if (s.manager_name?.trim()) chips.push(s.manager_name.split(' ')[0] ?? 'Manager');
  else if (s.risk?.trim()) chips.push(shortOwnerCopy(s.risk, 24));
  return chips.slice(0, 4);
}

export function storeToKpiItem(s: StoreSnapshot, trailing?: string): OwnerKpiListItem {
  return {
    id: s.dealership_id,
    title: s.dealership_name,
    detail: storeSubline(s) || undefined,
    chips: storeChips(s),
    trailing: trailing ?? bandBadge(s),
  };
}

function riskToKpiItem(r: PortfolioRisk): OwnerKpiListItem {
  return {
    id: r.dealership_id,
    title: r.store_name,
    detail: r.risk_type,
    chips: [
      `P${r.priority_score}`,
      shortOwnerCopy(r.root_cause, 36),
      r.primary_action ? shortOwnerCopy(r.primary_action, 28) : 'Open',
    ].filter(Boolean),
    trailing: 'Open',
  };
}

function mapStores(stores: StoreSnapshot[]): OwnerKpiListItem[] {
  return stores.map((s) => storeToKpiItem(s));
}

function group(title: string, stores: StoreSnapshot[]): OwnerKpiGroup {
  return { title, count: stores.length, items: mapStores(stores) };
}

export function buildPortfolioKpiDrawerReport(
  kind: PortfolioKpiKind,
  stores: StoreSnapshot[],
  risks: PortfolioRisk[],
  totals: PortfolioHealthTotals,
): {
  title: string;
  value: string;
  why: string;
  listTitle: string;
  footer: string;
  empty: string;
  stats: { label: string; value: string; hint?: string }[];
  groups?: OwnerKpiGroup[];
  items?: OwnerKpiListItem[];
  wide: boolean;
} {
  const buckets = bucketPortfolioStores(stores);
  const openRisks = risks
    .filter((r) => r.status !== 'resolved')
    .sort((a, b) => b.priority_score - a.priority_score);

  switch (kind) {
    case 'on_fire':
      return {
        title: 'On fire',
        value: String(totals.onFire),
        why: 'Health under 50. Act on these rooftops first.',
        listTitle: 'Stores',
        footer: 'Clear on fire, then tighten watch stores.',
        empty: 'No stores on fire.',
        wide: totals.onFire + totals.watch > 3,
        stats: [
          { label: 'On fire', value: String(totals.onFire) },
          { label: 'Watch', value: String(totals.watch) },
          { label: 'Flagged reps', value: String(totals.flaggedReps) },
        ],
        groups: [
          group('On fire', buckets.onFire.sort((a, b) => a.health_score - b.health_score)),
          group('Also on watch', buckets.watch.sort((a, b) => a.health_score - b.health_score)),
        ].filter((g) => (g.count ?? 0) > 0),
      };
    case 'watch':
      return {
        title: 'On watch',
        value: String(totals.watch),
        why: 'Yellow band. Coach before they hit red.',
        listTitle: 'Stores',
        footer: 'Focus watch stores with the lowest health score.',
        empty: 'Nothing on watch.',
        wide: totals.watch > 4,
        stats: [
          { label: 'Watch', value: String(totals.watch) },
          { label: 'On fire', value: String(totals.onFire) },
          {
            label: 'Avg health',
            value: totals.avgHealth != null ? String(totals.avgHealth) : 'N/A',
          },
        ],
        items: mapStores(
          buckets.watch.sort((a, b) => a.health_score - b.health_score),
        ),
      };
    case 'risk_impact':
      return {
        title: 'Open risks',
        value: String(totals.openRisks),
        why: 'Live signals. Highest priority first.',
        listTitle: 'Signals',
        footer: 'Assign coaching on the highest P score stores.',
        empty: 'No open risks.',
        wide: openRisks.length > 4,
        stats: [
          { label: 'Open', value: String(totals.openRisks) },
          {
            label: 'Top P',
            value: openRisks[0] ? String(openRisks[0].priority_score) : '0',
          },
          { label: 'Stores', value: String(totals.rooftops) },
        ],
        items: openRisks.map(riskToKpiItem),
      };
  }
}
