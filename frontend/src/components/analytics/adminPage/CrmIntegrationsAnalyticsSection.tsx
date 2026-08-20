'use client';

import { AlertCircle, Link2, Percent, Users } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import {
  AdminBlock,
  AdminChartCard,
  AdminDetailTable,
  AdminMetricRow,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { CrmIntegrationsAnalyticsPayload } from '@/features/hatch-admin/api';

function formatWhen(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function CrmIntegrationsAnalyticsSection({ data }: { data: CrmIntegrationsAnalyticsPayload }) {
  const useLine = data.leads_per_day.length >= 2;
  const lineData = data.leads_per_day.map((d) => ({ label: d.date.slice(5), count: d.count }));
  const barData = data.leads_by_source.map((d) => ({ name: d.source, count: d.count }));

  return (
    <div className="space-y-6">
      <AdminMetricRow
        metrics={[
          {
            title: 'Connected CRMs',
            value: String(data.connected_crms),
            caption: 'HubSpot / Salesforce / FUB',
            icon: Link2,
          },
          {
            title: 'Leads synced',
            value: data.leads_synced.toLocaleString(),
            caption: 'Last 30 days, non-manual',
            icon: Users,
          },
          {
            title: 'Sync errors',
            value: String(data.sync_errors),
            caption: 'Failed CRM syncs and workspace runs',
            icon: AlertCircle,
          },
          {
            title: 'Sync success rate',
            value: data.sync_success_rate == null ? '—' : `${data.sync_success_rate}%`,
            caption: 'Workspace runs, else last CRM syncs',
            icon: Percent,
          },
        ]}
      />

      <AdminChartCard
        title={useLine ? 'Leads synced per day' : 'Leads by source'}
        subtitle={useLine ? 'Non-manual leads by created date' : 'Not enough daily points — source mix instead'}
      >
        {useLine ? (
          lineData.length === 0 ? (
            <EmptyPanel title="No synced leads" hint="Connect a CRM and sync." minHeight={0} />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={lineData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="crmLeadFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...CHART_GRID} vertical={false} />
                <XAxis dataKey="label" {...CHART_AXIS} />
                <YAxis allowDecimals={false} {...CHART_AXIS} />
                <Tooltip content={<ChartTooltip valueLabel="Leads" />} cursor={CHART_CURSOR} />
                <Area type="monotone" dataKey="count" stroke="var(--blue)" strokeWidth={2} fill="url(#crmLeadFill)" />
              </AreaChart>
            </ResponsiveContainer>
          )
        ) : barData.length === 0 ? (
          <EmptyPanel title="No leads" hint="Manual and CRM leads will show here." minHeight={0} />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...CHART_GRID} vertical={false} />
              <XAxis dataKey="name" {...CHART_AXIS} />
              <YAxis allowDecimals={false} {...CHART_AXIS} />
              <Tooltip content={<ChartTooltip valueLabel="Leads" />} cursor={CHART_CURSOR} />
              <Bar dataKey="count" fill="var(--blue)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </AdminChartCard>

      <AdminBlock title="Connections" subtitle="CRM and workspace tools for this org.">
        <AdminDetailTable
          columns={['Kind', 'Provider', 'Status', 'Last sync', 'Detail']}
          empty="No CRM or workspace connections."
          rows={data.connections.map((c, i) => {
            const st = (c.status || '').toLowerCase();
            const tone = st === 'connected' || st === 'syncing' ? 'green' : st === 'error' || st === 'failed' ? 'red' : 'neutral';
            return {
              key: `${c.kind}-${c.provider}-${i}`,
              cells: [
                c.kind === 'crm' ? 'CRM' : 'Workspace',
                c.provider,
                <AdminPill key="st" tone={tone}>{c.status}</AdminPill>,
                formatWhen(c.last_sync_at),
                <span key="d" className="line-clamp-2 max-w-[28ch]">
                  {c.last_sync_error?.trim() ||
                    c.last_sync_status ||
                    (c.last_sync_leads_count != null ? `${c.last_sync_leads_count} leads` : '—')}
                </span>,
              ],
            };
          })}
        />
      </AdminBlock>
    </div>
  );
}
