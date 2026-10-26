'use client';

import {
  buildCostAnalysisKpiDrawerReport,
  type CostAnalysisKpiKind,
} from './costAnalysisKpi';
import type { CostAnalysisModel } from './model';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type CostAnalysisKpiDrawerKind = CostAnalysisKpiKind | null;

export function CostAnalysisKpiDrawer({
  kind,
  model,
  onClose,
}: {
  kind: CostAnalysisKpiDrawerKind;
  model: CostAnalysisModel;
  onClose: () => void;
}) {
  if (!kind) return null;

  const report = buildCostAnalysisKpiDrawerReport(kind, model);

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
