'use client';

import type { AgentBriefing } from './api';
import { buildBriefingKpiDrawerReport, type BriefingKpiKind } from './briefingKpi';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type BriefingKpiDrawerKind = BriefingKpiKind | null;

export function BriefingKpiDrawer({
  kind,
  data,
  onClose,
}: {
  kind: BriefingKpiDrawerKind;
  data: AgentBriefing;
  onClose: () => void;
}) {
  if (!kind) return null;

  const report = buildBriefingKpiDrawerReport(kind, data);

  return (
    <OwnerKpiBreakdownDrawer
      open={kind != null}
      onClose={onClose}
      title={report.title}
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
