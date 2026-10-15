'use client';

import type { PeopleReadinessModel } from './model';
import {
  buildPeopleReadinessKpiDrawerReport,
  type PeopleReadinessKpiKind,
} from './peopleReadinessKpi';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type PeopleReadinessKpiDrawerKind = PeopleReadinessKpiKind | null;

type SectionId =
  | 'distribution'
  | 'bench'
  | 'ramp'
  | 'turnover'
  | 'confidence'
  | 'performance';

export function PeopleReadinessKpiDrawer({
  kind,
  model,
  onClose,
  onFocusSection,
}: {
  kind: PeopleReadinessKpiDrawerKind;
  model: PeopleReadinessModel;
  onClose: () => void;
  onFocusSection?: (section: SectionId) => void;
}) {
  if (!kind) return null;

  const report = buildPeopleReadinessKpiDrawerReport(kind, model);

  const sectionForKind: Record<PeopleReadinessKpiKind, SectionId> = {
    ready: 'distribution',
    watch: 'distribution',
    at_risk: 'distribution',
    bench: 'bench',
  };

  return (
    <OwnerKpiBreakdownDrawer
      open={kind != null}
      onClose={onClose}
      title={report.title}
      subtitle={report.subtitle}
      value={report.value}
      why={report.why}
      listTitle={report.listTitle}
      stats={report.stats}
      groups={report.groups}
      items={report.items}
      empty={report.empty}
      footer={report.footer}
      wide={report.wide}
      onItemSelect={
        onFocusSection
          ? () => {
              onFocusSection(sectionForKind[kind]);
              onClose();
            }
          : undefined
      }
    />
  );
}
