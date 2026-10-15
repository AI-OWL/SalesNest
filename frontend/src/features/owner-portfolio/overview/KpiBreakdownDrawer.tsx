'use client';

import { useMemo } from 'react';
import type { PortfolioRisk, StoreSnapshot } from '@/features/owner-portfolio/api';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  buildPortfolioKpiDrawerReport,
  computePortfolioHealthTotals,
  type PortfolioKpiKind,
} from './portfolioHealthKpi';

export type KpiDrawerKind = PortfolioKpiKind | null;

/** Counts from portfolio overview API — keeps drawer hero aligned with KPI cards. */
export type PortfolioOverviewCounts = {
  onFire: number;
  watch: number;
  healthy: number;
};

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
  const totals = useMemo(
    () =>
      computePortfolioHealthTotals(stores, risks, counts
        ? { onFire: counts.onFire, watch: counts.watch, healthy: counts.healthy }
        : undefined),
    [stores, risks, counts],
  );

  const report = useMemo(() => {
    if (!kind) return null;
    return buildPortfolioKpiDrawerReport(kind, stores, risks, totals);
  }, [kind, stores, risks, totals]);

  return (
    <OwnerKpiBreakdownDrawer
      open={kind != null && report != null}
      onClose={onClose}
      title={report?.title ?? ''}
      value={report?.value}
      why={report?.why}
      stats={report?.stats}
      groups={report?.groups}
      items={report?.items}
      listTitle={report?.listTitle ?? 'Stores'}
      empty={report?.empty ?? 'Nothing to show.'}
      footer={report?.footer}
      wide={report?.wide}
      onItemSelect={(item) => onOpenStore(item.id)}
    />
  );
}
