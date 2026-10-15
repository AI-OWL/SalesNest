'use client';

import type { AgentBriefing } from './api';
import { buildBriefingKpiDrawerReport, type BriefingKpiKind } from './briefingKpi';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type BriefingKpiDrawerKind = BriefingKpiKind | null;

export function BriefingKpiDrawer({
  kind,
  data,
  onClose,
  onFocusTab,
}: {
  kind: BriefingKpiDrawerKind;
  data: AgentBriefing;
  onClose: () => void;
  onFocusTab?: (tab: 'digest' | 'actions' | 'history') => void;
}) {
  if (!kind) return null;

  const report = buildBriefingKpiDrawerReport(kind, data);

  const tabForKind: Record<BriefingKpiKind, 'digest' | 'actions' | 'history'> = {
    unread: 'digest',
    urgent: 'digest',
    pending: 'actions',
    resolved: 'history',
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
