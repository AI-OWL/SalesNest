'use client';

import type { PeopleReadinessModel } from './model';
import {
  buildPeopleReadinessKpiDrawerReport,
  type PeopleReadinessKpiKind,
} from './peopleReadinessKpi';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type PeopleReadinessKpiDrawerKind = PeopleReadinessKpiKind | null;

export function PeopleReadinessKpiDrawer({
  kind,
  model,
  onClose,
}: {
  kind: PeopleReadinessKpiDrawerKind;
  model: PeopleReadinessModel;
  onClose: () => void;
}) {
  if (!kind) return null;

  const report = buildPeopleReadinessKpiDrawerReport(kind, model);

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
