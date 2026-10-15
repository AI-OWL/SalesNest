'use client';

import { useMemo, type ReactNode } from 'react';
import type { PortfolioRisk, StoreSnapshot } from '@/features/owner-portfolio/api';
import {
  InsightBreakdownList,
  InsightQuickStats,
  InsightSidePanel,
  type InsightFact,
} from '@/components/analytics/InsightSidePanel';
import { ownerPanelFriendlyText, shortOwnerCopy } from '@/features/owner-portfolio/ownerPanelShort';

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

function storeFact(store: StoreSnapshot): InsightFact {
  const band =
    store.health_band === 'red'
      ? 'On fire'
      : store.health_band === 'yellow'
        ? 'Watch'
        : store.health_band === 'green'
          ? 'Healthy'
          : 'Gathering data';
  const secondary = ownerPanelFriendlyText(
    `${band}, health ${store.health_score}, ${store.flagged_reps} flagged rep${store.flagged_reps === 1 ? '' : 's'}`,
  );
  return {
    label: ownerPanelFriendlyText(store.dealership_name),
    secondary,
    detail: `${store.module_completion_pct}% modules`,
  };
}

function riskFact(risk: PortfolioRisk): InsightFact {
  return {
    label: ownerPanelFriendlyText(risk.store_name),
    secondary: ownerPanelFriendlyText(
      `${risk.risk_type}, ${shortOwnerCopy(risk.root_cause, 100)}`,
    ),
    detail: `Priority ${risk.priority_score}`,
  };
}

export function KpiBreakdownDrawer({
  kind,
  stores,
  risks,
  counts,
  onClose,
  onOpenStore: _onOpenStore,
}: {
  kind: KpiDrawerKind;
  stores: StoreSnapshot[];
  risks: PortfolioRisk[];
  counts?: PortfolioOverviewCounts;
  onClose: () => void;
  onOpenStore: (id: string) => void;
}) {
  void _onOpenStore;
  const buckets = useMemo(() => bucketStores(stores), [stores]);
  const openRisks = useMemo(
    () => risks.filter((r) => r.status !== 'resolved'),
    [risks],
  );

  const onFireCount = counts?.onFire ?? buckets.onFire.length;
  const watchCount = counts?.watch ?? buckets.watch.length;
  const healthyCount = counts?.healthy ?? buckets.healthy.length;

  const panel = useMemo(() => {
    const mixStats = [
      { label: 'On fire', value: String(onFireCount) },
      { label: 'Watch', value: String(watchCount) },
      { label: 'Healthy', value: String(healthyCount) },
    ];

    if (kind === 'on_fire') {
      return {
        title: 'Stores on fire',
        value: String(onFireCount),
        summary: shortOwnerCopy(
          'Red health under 50. Full list below. Give these rooftops a manager plan this week.',
        ),
        facts: [] as InsightFact[],
        learn: ['Start with critical stores, then watch list before they slip.'],
        extra: (
          <div className="space-y-6">
            <section>
              <h3 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                Snapshot
              </h3>
              <InsightQuickStats className="mt-2.5" items={mixStats} />
            </section>
            <InsightBreakdownList
              title="Critical rooftops"
              facts={buckets.onFire.map(storeFact)}
              dense
            />
            {buckets.watch.length > 0 ? (
              <InsightBreakdownList title="Also on watch" facts={buckets.watch.map(storeFact)} dense />
            ) : null}
          </div>
        ),
      };
    }
    if (kind === 'risk_impact') {
      return {
        title: 'Open risks',
        value: String(openRisks.length),
        summary: shortOwnerCopy('Each row shows store, risk type, and cause.'),
        facts: openRisks.map(riskFact),
        factsTitle: 'Open signals',
        learn: ['Clear highest priority first. Confirm coaching is assigned.'],
        extra: null as ReactNode,
      };
    }
    if (kind === 'rooftops') {
      return {
        title: 'Rooftops tracked',
        value: String(stores.length),
        summary: shortOwnerCopy('Every store with health, flags, and training progress.'),
        facts: [] as InsightFact[],
        learn: ['Copy playbooks from healthy stores to watch and on fire rooftops.'],
        extra: (
          <div className="space-y-6">
            <section>
              <h3 className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                Snapshot
              </h3>
              <InsightQuickStats
                className="mt-2.5"
                items={[
                  ...mixStats,
                  { label: 'Gathering data', value: String(buckets.gathering.length) },
                ]}
              />
            </section>
            {buckets.healthy.length > 0 ? (
              <InsightBreakdownList title="Healthy" facts={buckets.healthy.map(storeFact)} dense />
            ) : null}
            {buckets.watch.length > 0 ? (
              <InsightBreakdownList title="Watch" facts={buckets.watch.map(storeFact)} dense />
            ) : null}
            {buckets.onFire.length > 0 ? (
              <InsightBreakdownList title="On fire" facts={buckets.onFire.map(storeFact)} dense />
            ) : null}
            {buckets.gathering.length > 0 ? (
              <InsightBreakdownList
                title="Gathering data"
                facts={buckets.gathering.map((s) => ({
                  label: ownerPanelFriendlyText(s.dealership_name),
                  secondary: ownerPanelFriendlyText(
                    'New store. Not enough Hatch activity to score yet.',
                  ),
                }))}
              />
            ) : null}
          </div>
        ),
      };
    }
    return null;
  }, [
    kind,
    buckets,
    openRisks,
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
      title={ownerPanelFriendlyText(panel.title)}
      value={panel.value}
      summary={panel.summary}
      facts={panel.facts}
      factsTitle={ownerPanelFriendlyText(panel.factsTitle ?? 'Stores')}
      learnTitle="Next step"
      learn={panel.learn.map((line) => ownerPanelFriendlyText(line))}
      extra={panel.extra}
    />
  );
}
