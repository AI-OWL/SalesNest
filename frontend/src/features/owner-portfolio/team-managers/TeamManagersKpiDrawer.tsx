'use client';

import {
  buildTeamManagersKpiDrawerReport,
  type TeamManagersKpiContext,
  type TeamManagersKpiKind,
} from './teamManagersKpi';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type TeamManagersKpiDrawerKind = TeamManagersKpiKind | null;

export function TeamManagersKpiDrawer({
  kind,
  context,
  onClose,
  onInviteStore,
}: {
  kind: TeamManagersKpiDrawerKind;
  context: TeamManagersKpiContext;
  onClose: () => void;
  onInviteStore?: (storeId: string) => void;
}) {
  if (!kind) return null;

  const report = buildTeamManagersKpiDrawerReport(kind, context, { onInviteStore });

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
      items={report.items}
      empty={report.empty}
      footer={report.footer}
      wide={report.wide}
    />
  );
}
