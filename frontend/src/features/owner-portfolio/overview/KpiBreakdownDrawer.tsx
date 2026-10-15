'use client';

import { useMemo, type ReactNode } from 'react';
import type { PortfolioRisk, StoreSnapshot } from '@/features/owner-portfolio/api';
import {
  InsightBreakdownList,
  InsightSidePanel,
  type InsightFact,
} from '@/components/analytics/InsightSidePanel';

export type KpiDrawerKind = 'on_fire' | 'risk_impact' | 'rooftops' | null;

/** Counts from portfolio overview API — keeps drawer hero aligned with KPI cards. */
export type PortfolioOverviewCounts = {
  onFire: number;
  watch: number;
  healthy: number;
};

function bucketStores(stores: StoreSnapshot[]) {
  const ready = stores.filter((s) => !s.data_insufficient);
  const onFire = ready.filter((s) => s.health_band === 'red');
  const watch = ready.filter((s) => s.health_band === 'yellow');
  const healthy = ready.filter((s) => s.health_band === 'green');
  const gathering = stores.filter((s) => s.data_insufficient);
  return { onFire, watch, healthy, gathering, ready };
}

function storeFact(
  store: StoreSnapshot,
  trailing: string,
  onOpen: (id: string) => void,
  onClose: () => void,
): InsightFact {
  return {
    label: store.dealership_name,
    detail: trailing || `Health ${store.health_score}`,
    onSelect: () => {
      onOpen(store.dealership_id);
      onClose();
    },
  };
}

function countFacts(rows: { label: string; value: string }[]): InsightFact[] {
  return rows.map((row) => ({ label: row.label, detail: row.value }));
}

export function KpiBreakdownDrawer({
  kind,
  stores,
  risks,
  counts,
  onClose,
  onOpenStore,
}: {
  kind: KpiDrawerKind;
  stores: StoreSnapshot[];
  risks: PortfolioRisk[];
  counts?: PortfolioOverviewCounts;
  onClose: () => void;
  onOpenStore: (id: string) => void;
}) {
  const buckets = useMemo(() => bucketStores(stores), [stores]);
  const openRisks = useMemo(
    () => risks.filter((r) => r.status !== 'resolved'),
    [risks],
  );

  const onFireCount = counts?.onFire ?? buckets.onFire.length;
  const watchCount = counts?.watch ?? buckets.watch.length;
  const healthyCount = counts?.healthy ?? buckets.healthy.length;

  const panel = useMemo(() => {
    if (kind === 'on_fire') {
      return {
        title: 'Stores on fire',
        subtitle: 'Health under 50 — breakdown by readiness and active signals.',
        value: String(onFireCount),
        summary:
          'Rooftops in the red health band need intervention this week. Open a store to see flagged reps and module gaps.',
        facts: countFacts([
          { label: 'On fire', value: String(onFireCount) },
          { label: 'Watch', value: String(watchCount) },
          { label: 'Healthy', value: String(healthyCount) },
        ]),
        learn: ['Start with the critical list, then check watch stores before they slip further.'],
        extra: (
          <div className="space-y-6">
            <InsightBreakdownList
              title="Critical (health < 50)"
              facts={buckets.onFire.map((s) =>
                storeFact(s, `${s.flagged_reps} flagged`, onOpenStore, onClose),
              )}
            />
            <InsightBreakdownList
              title="Also on watch"
              facts={buckets.watch.map((s) =>
                storeFact(s, `${s.flagged_reps} flagged`, onOpenStore, onClose),
              )}
            />
          </div>
        ),
        wide: true,
      };
    }
    if (kind === 'risk_impact') {
      return {
        title: 'Open risks',
        subtitle: 'Active intervention signals by store and risk type.',
        value: String(openRisks.length),
        summary: 'Each row is an open intervention signal. Open the store to see the full branch report.',
        facts: openRisks.map((r) => ({
          label: `${r.store_name} — ${r.risk_type}`,
          detail: r.root_cause.slice(0, 80),
          onSelect: () => {
            onOpenStore(r.dealership_id);
            onClose();
          },
        })),
        learn: ['Resolve the highest-severity risks first, then confirm managers have a coaching plan.'],
        extra: null as ReactNode,
        wide: openRisks.length > 4,
      };
    }
    if (kind === 'rooftops') {
      return {
        title: 'Rooftops tracked',
        subtitle: 'Health and data readiness across the full portfolio.',
        value: String(stores.length),
        summary: 'Portfolio-wide health mix. Select any store to open its branch report.',
        facts: countFacts([
          { label: 'On fire', value: String(onFireCount) },
          { label: 'Watch', value: String(watchCount) },
          { label: 'Healthy', value: String(healthyCount) },
          { label: 'Gathering data', value: String(buckets.gathering.length) },
        ]),
        learn: ['Compare healthy rooftops on Benchmarking and copy playbooks to stores that are behind.'],
        extra: (
          <div className="space-y-6">
            <InsightBreakdownList
              title="Healthy"
              facts={buckets.healthy.map((s) =>
                storeFact(s, `${s.flagged_reps} flagged`, onOpenStore, onClose),
              )}
            />
            <InsightBreakdownList
              title="Watch"
              facts={buckets.watch.map((s) =>
                storeFact(s, `${s.flagged_reps} flagged`, onOpenStore, onClose),
              )}
            />
            <InsightBreakdownList
              title="On fire"
              facts={buckets.onFire.map((s) =>
                storeFact(s, `${s.flagged_reps} flagged`, onOpenStore, onClose),
              )}
            />
            {buckets.gathering.length > 0 ? (
              <InsightBreakdownList
                title="Gathering data"
                facts={buckets.gathering.map((s) => storeFact(s, 'New store', onOpenStore, onClose))}
              />
            ) : null}
          </div>
        ),
        wide: true,
      };
    }
    return null;
  }, [
    kind,
    buckets,
    openRisks,
    onOpenStore,
    onClose,
    stores.length,
    onFireCount,
    watchCount,
    healthyCount,
  ]);

  if (!panel) return null;

  return (
    <InsightSidePanel
      open={kind != null}
      onClose={onClose}
      title={panel.title}
      subtitle={panel.subtitle}
      value={panel.value}
      summary={panel.summary}
      facts={panel.facts}
      learnTitle="What to do"
      learn={panel.learn}
      extra={panel.extra}
      wide={panel.wide}
    />
  );
}
