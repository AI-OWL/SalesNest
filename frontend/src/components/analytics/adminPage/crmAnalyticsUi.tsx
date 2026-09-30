'use client';

import { Briefcase, Database, Link2, RefreshCw } from 'lucide-react';
import {
  ADMIN_DENSE_STACK,
  AdminMetricRow,
  AdminSectionTabList,
  ADMIN_EMPTY,
  type AdminMetric,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { CrmIntegrationsAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  analyticsRangeMetricsCaption,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';
import { buildCrmSyncSummary } from '@/lib/analytics/crmAnalyticsDerived';

export type CrmView = 'overview' | 'health';

export function buildCrmMetrics(data: CrmIntegrationsAnalyticsPayload): AdminMetric[] {
  const summary = data.sync_summary
    ? {
        connectedCrms: data.sync_summary.connected_crms,
        dealsInDna: data.sync_summary.deals_in_dna,
        objectionsInDna: data.sync_summary.objections_in_dna,
        syncErrors: data.sync_summary.sync_errors,
        syncSuccessRate: data.sync_summary.sync_success_rate,
      }
    : buildCrmSyncSummary(data);

  const fieldObjs = data.field_intelligence?.objections?.length ?? summary.objectionsInDna;
  const uncovered =
    data.field_intelligence?.objections?.filter((o) => !o.scenario_exists).length ?? 0;

  return [
    {
      title: 'Connected CRMs',
      value: String(summary.connectedCrms),
      caption:
        data.connected_workspaces > 0
          ? `${data.connected_workspaces} workspace tool${data.connected_workspaces === 1 ? '' : 's'}`
          : summary.connectedCrms > 0
            ? 'CRM linked'
            : 'None connected',
      icon: Link2,
      iconShell:
        summary.connectedCrms > 0
          ? WORKSPACE_KPI_ICON_SHELL.emerald
          : WORKSPACE_KPI_ICON_SHELL.orange,
      report: {
        why: 'CRMs linked to this workspace.',
        parts: [
          { label: 'CRMs', value: String(summary.connectedCrms) },
          { label: 'Other tools', value: String(data.connected_workspaces) },
        ],
        ramp:
          summary.connectedCrms > 0
            ? 'The CRM is connected. Check the last update.'
            : 'Connect the CRM so practice uses real deals.',
      },
    },
    {
      title: 'Deals in Company Information',
      value: summary.dealsInDna.toLocaleString(),
      caption:
        summary.dealsInDna > 0
          ? 'From the last CRM update'
          : 'Update deals to fill this in',
      icon: Briefcase,
      iconShell:
        summary.dealsInDna > 0
          ? WORKSPACE_KPI_ICON_SHELL.sky
          : WORKSPACE_KPI_ICON_SHELL.neutral,
      report: {
        why: 'Deals brought into company knowledge.',
        parts: [{ label: 'Deals', value: summary.dealsInDna.toLocaleString() }],
        ramp:
          summary.dealsInDna > 0
            ? 'Use these deals in the next practice.'
            : 'Update deals from the CRM.',
      },
    },
    {
      title: 'Field objections',
      value: String(fieldObjs),
      caption:
        uncovered > 0
          ? `${uncovered} without a Training Hub scenario`
          : fieldObjs > 0
            ? 'Mapped for coaching coverage'
            : 'No objections extracted yet',
      icon: Database,
      iconShell:
        uncovered > 0
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : fieldObjs > 0
            ? WORKSPACE_KPI_ICON_SHELL.violet
            : WORKSPACE_KPI_ICON_SHELL.neutral,
      report: {
        why: 'Objections taken from deal notes.',
        parts: [
          { label: 'Objections', value: String(fieldObjs) },
          { label: 'No scenario yet', value: String(uncovered) },
        ],
        ramp:
          uncovered > 0
            ? 'Add a scenario for each objection that has no practice.'
            : fieldObjs > 0
              ? 'Each objection has a scenario.'
              : 'Update deals so objections can show up here.',
      },
    },
    {
      title: 'Sync success',
      value:
        summary.syncSuccessRate == null ? ADMIN_EMPTY : `${summary.syncSuccessRate}%`,
      caption:
        summary.syncErrors > 0
          ? `${summary.syncErrors} error${summary.syncErrors === 1 ? '' : 's'} this period`
          : data.workspace_sync_runs > 0
            ? `${data.workspace_sync_runs} workspace runs`
            : 'No sync runs in range',
      icon: RefreshCw,
      iconShell:
        summary.syncErrors > 0
          ? WORKSPACE_KPI_ICON_SHELL.orange
          : (summary.syncSuccessRate ?? 100) >= 90
            ? WORKSPACE_KPI_ICON_SHELL.emerald
            : WORKSPACE_KPI_ICON_SHELL.amber,
      report: {
        why: 'Share of CRM updates that finished.',
        parts: [
          {
            label: 'Landed',
            value: summary.syncSuccessRate == null ? ADMIN_EMPTY : `${summary.syncSuccessRate}%`,
          },
          { label: 'Failed', value: String(summary.syncErrors) },
        ],
        ramp:
          summary.syncErrors > 0
            ? 'Retry the failed CRM update.'
            : 'Updates are landing. No action needed.',
      },
    },
  ];
}

export function CrmAnalyticsHeader({
  data,
  dateRange,
  view,
  onViewChange,
  healthProblems,
}: {
  data: CrmIntegrationsAnalyticsPayload;
  dateRange: AnalyticsDateRange;
  view: CrmView;
  onViewChange: (v: CrmView) => void;
  healthProblems: number;
}) {
  const period = analyticsRangeMetricsCaption(dateRange);
  const tabs = [
    { id: 'overview' as const, label: 'Overview' },
    { id: 'health' as const, label: 'Health', count: healthProblems },
  ];

  const microBits = [
    data.connected_crms > 0 ? `${data.connected_crms} CRM` : 'No CRM',
    data.connected_workspaces > 0
      ? `${data.connected_workspaces} workspace`
      : null,
    data.deals_in_dna > 0 ? `${data.deals_in_dna.toLocaleString()} deals in DNA` : null,
    data.sync_errors > 0 ? `${data.sync_errors} sync errors` : null,
  ].filter(Boolean);

  return (
    <div className={ADMIN_DENSE_STACK}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            CRM · <span className="font-medium text-[color:var(--t2)]">{period}</span>
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sn-sm text-[color:var(--t2)]">
            {microBits.map((bit, i) => (
              <span key={`${bit}-${i}`} className="inline-flex items-center gap-2">
                {i > 0 ? <span aria-hidden>·</span> : null}
                {bit}
              </span>
            ))}
          </p>
        </div>
        <AdminSectionTabList
          label="CRM analytics view"
          tabs={tabs}
          activeId={view}
          onChange={(id) => onViewChange(id as CrmView)}
        />
      </div>
      {view === 'overview' ? <AdminMetricRow metrics={buildCrmMetrics(data)} /> : null}
    </div>
  );
}
