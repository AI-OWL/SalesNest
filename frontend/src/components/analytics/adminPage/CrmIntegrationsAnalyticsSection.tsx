'use client';

import { useMemo } from 'react';
import { AlertCircle, Briefcase, HardDrive, Link2, Percent } from 'lucide-react';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import { CrmDnaEnrichmentPanel } from '@/components/analytics/adminPage/CrmDnaEnrichmentPanel';
import { CrmSyncHealthPanel } from '@/components/analytics/adminPage/CrmSyncHealthPanel';
import { IntegrationsSyncActivityChart } from '@/components/analytics/adminPage/IntegrationsSyncActivityChart';
import {
  ADMIN_SPLIT_3_2_GRID,
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  AdminMetricRow,
  AdminPill,
  AdminSplitCol,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { CrmIntegrationsAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  buildSyncActivitySeries,
  classifyConnection,
  connectionDnaDetail,
  connectionTone,
  formatSyncWhen,
} from '@/lib/analytics/crmAnalyticsDerived';
import {
  mapConnectionHealthFromApi,
  mapCrmSyncSummaryFromApi,
} from '@/lib/analytics/mapAdminAnalyticsApi';
import {
  analyticsRangeMetricsCaption,
  type AnalyticsDateRange,
} from '@/lib/analytics/analyticsDateRange';

export function CrmIntegrationsAnalyticsSection({
  data,
  dateRange,
}: {
  data: CrmIntegrationsAnalyticsPayload;
  dateRange: AnalyticsDateRange;
}) {
  const periodCaption = analyticsRangeMetricsCaption(dateRange);
  const activity = useMemo(() => buildSyncActivitySeries(data), [data]);
  const summary = useMemo(
    () => (data.sync_summary ? mapCrmSyncSummaryFromApi(data.sync_summary) : null),
    [data.sync_summary],
  );
  const healthBuckets = useMemo(
    () => (data.connection_health ? mapConnectionHealthFromApi(data.connection_health) : []),
    [data.connection_health],
  );
  if (!summary) return null;

  return (
    <ViewMotion>
      <AdminMetricRow
        metrics={[
          {
            title: 'CRM connections',
            value: String(data.connected_crms),
            caption: 'HubSpot · Salesforce · FUB',
            icon: Link2,
          },
          {
            title: 'Workspace tools',
            value: String(data.connected_workspaces),
            caption: 'Slack · Drive · Gmail',
            icon: HardDrive,
          },
          {
            title: 'Deals in DNA',
            value: data.deals_in_dna.toLocaleString(),
            caption: `${data.objections_in_dna.toLocaleString()} objections mapped`,
            icon: Briefcase,
          },
          {
            title: 'Sync success',
            value: data.sync_success_rate == null ? ADMIN_EMPTY : `${data.sync_success_rate}%`,
            caption:
              data.sync_errors > 0
                ? `${data.sync_errors} errors · ${data.workspace_sync_runs} workspace runs`
                : `${data.workspace_sync_runs} workspace runs in period`,
            icon: data.sync_errors > 0 ? AlertCircle : Percent,
          },
        ]}
      />

      <div className={ADMIN_SPLIT_3_2_GRID}>
        <AdminSplitCol span={3}>
          <IntegrationsSyncActivityChart
            series={activity}
            periodCaption={periodCaption}
            totalRuns={data.workspace_sync_runs}
            eventsIngested={data.workspace_events_ingested}
          />
        </AdminSplitCol>
        <AdminSplitCol span={2} className="grid min-h-0 grid-rows-2 gap-4 [&>*]:min-h-0">
          <CrmDnaEnrichmentPanel summary={summary} />
          <CrmSyncHealthPanel buckets={healthBuckets} summary={summary} />
        </AdminSplitCol>
      </div>

      <AdminBlock
        title="Connections"
        subtitle="CRM feeds Company DNA (deals & objections). Workspace tools ingest knowledge from Slack, Drive, and Gmail."
      >
        <AdminDetailTable
          columns={['Kind', 'Provider', 'Status', 'Last sync', 'Detail']}
          empty="No CRM or workspace connections."
          scrollable
          rows={data.connections.map((c, i) => {
            const health = classifyConnection(c);
            const tone = connectionTone(health);
            return {
              key: `${c.kind}-${c.provider}-${i}`,
              cells: [
                c.kind === 'crm' ? 'CRM' : 'Workspace',
                c.provider,
                <AdminPill key="st" tone={tone}>
                  {c.status}
                </AdminPill>,
                formatSyncWhen(c.last_sync_at),
                <span key="d" className="line-clamp-2 max-w-[32ch]">
                  {connectionDnaDetail(c)}
                </span>,
              ],
            };
          })}
        />
      </AdminBlock>
    </ViewMotion>
  );
}
