'use client';

import type { BenchmarkingScope } from './benchmarkingKpi';
import {
  buildBenchmarkingKpiDrawerReport,
  type BenchmarkingKpiKind,
} from './benchmarkingKpi';
import type { BenchmarkingModel } from './model';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type BenchmarkingKpiDrawerKind = BenchmarkingKpiKind | null;

export function BenchmarkingKpiDrawer({
  kind,
  model,
  scope,
  onClose,
}: {
  kind: BenchmarkingKpiDrawerKind;
  model: BenchmarkingModel;
  scope: BenchmarkingScope;
  onClose: () => void;
}) {
  if (!kind) return null;

  const report = buildBenchmarkingKpiDrawerReport(kind, model, scope);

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
