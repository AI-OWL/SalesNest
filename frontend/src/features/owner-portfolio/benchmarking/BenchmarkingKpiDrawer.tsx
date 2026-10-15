'use client';

import type { BenchmarkingScope } from './benchmarkingKpi';
import {
  buildBenchmarkingKpiDrawerReport,
  type BenchmarkingKpiKind,
} from './benchmarkingKpi';
import type { BenchmarkingModel } from './model';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type BenchmarkingKpiDrawerKind = BenchmarkingKpiKind | null;

type SectionId = 'stores' | 'peers' | 'playbooks';

export function BenchmarkingKpiDrawer({
  kind,
  model,
  scope,
  onClose,
  onFocusSection,
}: {
  kind: BenchmarkingKpiDrawerKind;
  model: BenchmarkingModel;
  scope: BenchmarkingScope;
  onClose: () => void;
  onFocusSection?: (section: SectionId) => void;
}) {
  if (!kind) return null;

  const report = buildBenchmarkingKpiDrawerReport(kind, model, scope);

  const sectionForKind: Record<BenchmarkingKpiKind, SectionId> = {
    lagging: 'stores',
    portfolio: 'stores',
    peers: 'peers',
    playbooks: 'playbooks',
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
