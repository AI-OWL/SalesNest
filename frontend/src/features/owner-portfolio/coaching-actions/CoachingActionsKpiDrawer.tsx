'use client';

import type { CoachingScope } from './coachingActionsKpi';
import {
  buildCoachingActionsKpiDrawerReport,
  type CoachingActionsKpiKind,
} from './coachingActionsKpi';
import type { CoachingActionsModel } from './model';
import { OwnerKpiBreakdownDrawer } from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';

export type CoachingActionsKpiDrawerKind = CoachingActionsKpiKind | null;

export function CoachingActionsKpiDrawer({
  kind,
  model,
  scope,
  onClose,
}: {
  kind: CoachingActionsKpiDrawerKind;
  model: CoachingActionsModel;
  scope: CoachingScope;
  onClose: () => void;
}) {
  if (!kind) return null;

  const report = buildCoachingActionsKpiDrawerReport(kind, model, scope);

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
