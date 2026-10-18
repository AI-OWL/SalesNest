'use client';

import type { TrainingDna } from './api';
import { buildTrainingDnaKpiDrawerReport, type TrainingDnaKpiKind } from './trainingDnaKpi';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type TrainingDnaKpiDrawerKind = TrainingDnaKpiKind | null;

export function TrainingDnaKpiDrawer({
  kind,
  data,
  onClose,
}: {
  kind: TrainingDnaKpiDrawerKind;
  data: TrainingDna;
  onClose: () => void;
}) {
  if (!kind) return null;

  const report = buildTrainingDnaKpiDrawerReport(kind, data);

  return (
    <OwnerKpiBreakdownDrawer
      open={kind != null}
      onClose={onClose}
      title={report.title}
      subtitle={data.group_name}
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
