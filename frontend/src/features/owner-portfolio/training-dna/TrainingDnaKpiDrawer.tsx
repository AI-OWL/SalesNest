'use client';

import type { TrainingDna } from './api';
import { buildTrainingDnaKpiDrawerReport, type TrainingDnaKpiKind } from './trainingDnaKpi';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type TrainingDnaKpiDrawerKind = TrainingDnaKpiKind | null;

type TabId = 'dna' | 'modules' | 'objections';

export function TrainingDnaKpiDrawer({
  kind,
  data,
  onClose,
  onFocusTab,
}: {
  kind: TrainingDnaKpiDrawerKind;
  data: TrainingDna;
  onClose: () => void;
  onFocusTab?: (tab: TabId) => void;
}) {
  if (!kind) return null;

  const report = buildTrainingDnaKpiDrawerReport(kind, data);

  const tabForKind: Record<TrainingDnaKpiKind, TabId> = {
    dna: 'dna',
    needs_update: 'dna',
    modules: 'modules',
    objections: 'objections',
  };

  return (
    <OwnerKpiBreakdownDrawer
      open={kind != null}
      onClose={onClose}
      title={report.title}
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
        onFocusTab
          ? () => {
              onFocusTab(tabForKind[kind]);
              onClose();
            }
          : undefined
      }
    />
  );
}
