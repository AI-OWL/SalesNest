'use client';

import {
  buildLeaderboardsKpiDrawerReport,
  type LeaderboardsKpiKind,
} from './leaderboardsKpi';
import type { LeaderboardsModel } from './model';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type LeaderboardsKpiDrawerKind = LeaderboardsKpiKind | null;

export function LeaderboardsKpiDrawer({
  kind,
  model,
  onClose,
}: {
  kind: LeaderboardsKpiDrawerKind;
  model: LeaderboardsModel;
  onClose: () => void;
}) {
  if (!kind) return null;

  const report = buildLeaderboardsKpiDrawerReport(kind, model);

  return (
    <OwnerKpiBreakdownDrawer
      open={kind != null}
      onClose={onClose}
      title={report.title}
      subtitle={report.subtitle}
      value={report.value}
      why={report.why}
      ramp={report.ramp}
      chart={report.chart}
      people={report.people}
      listTitle={report.listTitle}
      stats={report.stats}
      groups={report.groups}
      items={report.items}
      empty={report.empty}
      footer={report.footer}
      wide={report.wide}
    />
  );
}
