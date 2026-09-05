'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { A_META, ViewMotion } from '@/components/analytics/analyticsUi';
import {
  ADMIN_DENSE_STACK,
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { CrmIntegrationsAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { analyticsRangeMetricsCaption } from '@/lib/analytics/analyticsDateRange';
import {
  classifyConnection,
  formatSyncWhen,
} from '@/lib/analytics/crmAnalyticsDerived';
import { cn } from '@/lib/utils';

type Props = {
  data: CrmIntegrationsAnalyticsPayload;
  dateRange: AnalyticsDateRange;
};

type Conn = CrmIntegrationsAnalyticsPayload['connections'][number];

const CRM_BRAND: Record<
  string,
  { label: string; initials: string; logoColor: string; logoBg: string; logoBorder: string }
> = {
  hubspot: {
    label: 'HubSpot',
    initials: 'HS',
    logoColor: '#E8601C',
    logoBg: '#FFF4E8',
    logoBorder: 'rgba(232, 96, 28, 0.25)',
  },
  salesforce: {
    label: 'Salesforce',
    initials: 'SF',
    logoColor: '#00A1E0',
    logoBg: '#EEF5FF',
    logoBorder: 'rgba(0, 161, 224, 0.22)',
  },
  followupboss: {
    label: 'Follow Up Boss',
    initials: 'FU',
    logoColor: '#B42318',
    logoBg: '#FEF3F2',
    logoBorder: 'rgba(180, 35, 24, 0.2)',
  },
  fub: {
    label: 'Follow Up Boss',
    initials: 'FU',
    logoColor: '#B42318',
    logoBg: '#FEF3F2',
    logoBorder: 'rgba(180, 35, 24, 0.2)',
  },
};

const WS_BRAND: Record<string, { label: string; initials: string }> = {
  slack: { label: 'Slack', initials: 'SL' },
  google_drive: { label: 'Drive', initials: 'GD' },
  gdrive: { label: 'Drive', initials: 'GD' },
  gmail: { label: 'Gmail', initials: 'GM' },
  google_calendar: { label: 'Calendar', initials: 'GC' },
  calendar: { label: 'Calendar', initials: 'GC' },
  microsoft_teams: { label: 'Teams', initials: 'MT' },
  chat: { label: 'Chat', initials: 'CH' },
};

const CARD =
  'w-full max-w-[280px] rounded-[12px] border border-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))] bg-[color:var(--s3)] p-4';

function providerKey(provider: string): string {
  return provider.trim().toLowerCase().replace(/\s+/g, '_');
}

function crmBrand(provider: string) {
  const key = providerKey(provider);
  return (
    CRM_BRAND[key] ?? {
      label: provider,
      initials: provider.slice(0, 2).toUpperCase() || 'CR',
      logoColor: 'var(--t1)',
      logoBg: 'var(--s2)',
      logoBorder: 'var(--line2)',
    }
  );
}

function wsLabel(provider: string): { label: string; initials: string } {
  const key = providerKey(provider);
  return WS_BRAND[key] ?? { label: provider, initials: provider.slice(0, 2).toUpperCase() || 'WS' };
}

function isHealthyConn(c: Conn): boolean {
  return classifyConnection(c) === 'healthy';
}

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

function freshnessTone(days: number | null): 'green' | 'amber' | 'red' | 'neutral' {
  if (days == null) return 'neutral';
  if (days < 14) return 'green';
  if (days <= 30) return 'amber';
  return 'red';
}

function formatDuration(sec: number | null | undefined): string {
  if (sec == null || sec < 0) return ADMIN_EMPTY;
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function statusPill(status: string) {
  const s = status.toLowerCase();
  if (s === 'success' || s === 'ok' || s === 'completed' || s === 'complete') {
    return <AdminPill tone="green">Success</AdminPill>;
  }
  if (s === 'failed' || s === 'error') {
    return <AdminPill tone="red">Failed</AdminPill>;
  }
  if (s === 'partial') {
    return <AdminPill tone="amber">Partial</AdminPill>;
  }
  return <AdminPill tone="neutral">{status || '—'}</AdminPill>;
}

function CrmConnectionsCards({ connections }: { connections: Conn[] }) {
  const crm = connections.filter((c) => c.kind === 'crm');

  if (crm.length === 0) {
    return (
      <AdminBlock title="CRM connections" subtitle="HubSpot, Salesforce, and Follow Up Boss.">
        <p className={cn('max-w-[52ch]', A_META)}>
          No CRM connected.{' '}
          <Link
            href="/settings/integrations"
            className="font-semibold text-[color:var(--blue)] hover:underline"
          >
            Connect in Settings → Integrations
          </Link>
        </p>
      </AdminBlock>
    );
  }

  return (
    <AdminBlock title="CRM connections" subtitle="Connection status and last successful sync.">
      <div className="flex flex-wrap gap-3">
        {crm.map((c, i) => {
          const brand = crmBrand(c.provider);
          const ok = isHealthyConn(c);
          const error = c.last_sync_error?.trim() || (!ok ? c.last_sync_status || c.status : null);
          return (
            <article key={`${c.provider}-${i}`} className={CARD}>
              <div className="flex items-start gap-3">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-[10px] text-[12px] font-bold"
                  style={{
                    background: brand.logoBg,
                    color: brand.logoColor,
                    border: `1px solid ${brand.logoBorder}`,
                  }}
                  aria-hidden
                >
                  {brand.initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-[color:var(--t1)]">{brand.label}</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-[12px] text-[color:var(--t2)]">
                    <span
                      className="size-1.5 rounded-full"
                      style={{ background: ok ? 'var(--g)' : 'var(--r)' }}
                      aria-hidden
                    />
                    {ok ? (
                      <span className="text-[color:var(--g)]">Connected</span>
                    ) : (
                      <span className="text-[color:var(--r)]">Error</span>
                    )}
                  </p>
                </div>
              </div>

              {!ok && error ? (
                <p className="mt-3 line-clamp-2 text-[12px] leading-snug text-[color:var(--r)]">
                  {error}
                </p>
              ) : null}

              <dl className="mt-3 space-y-1.5 text-[12px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[color:var(--t2)]">Last sync</dt>
                  <dd className="tabular-nums text-[color:var(--t1)]">
                    {formatSyncWhen(c.last_sync_at)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[color:var(--t2)]">Deals analyzed</dt>
                  <dd className="font-semibold tabular-nums text-[color:var(--t1)]">
                    {(c.last_sync_deals_count ?? 0).toLocaleString()}
                  </dd>
                </div>
              </dl>

              <Link
                href={`/settings/integrations?provider=${encodeURIComponent(providerKey(c.provider))}`}
                className="mt-3 inline-block text-[12.5px] font-semibold text-[color:var(--blue)] hover:underline"
              >
                Sync now
              </Link>
            </article>
          );
        })}
      </div>
    </AdminBlock>
  );
}

function EnrichmentFreshnessCard({ data }: { data: CrmIntegrationsAnalyticsPayload }) {
  const crm = data.connections.filter((c) => c.kind === 'crm');
  const successful = crm
    .filter((c) => {
      const st = (c.last_sync_status || '').toLowerCase();
      return (
        Boolean(c.last_sync_at) &&
        (st === 'success' ||
          st === 'ok' ||
          st === 'completed' ||
          st === 'complete' ||
          !st ||
          classifyConnection(c) === 'healthy')
      );
    })
    .sort((a, b) => {
      const ta = a.last_sync_at ? new Date(a.last_sync_at).getTime() : 0;
      const tb = b.last_sync_at ? new Date(b.last_sync_at).getTime() : 0;
      return tb - ta;
    });

  const latest = successful[0] ?? null;
  const days = daysSince(latest?.last_sync_at);
  const tone = freshnessTone(days);
  const brand = latest ? crmBrand(latest.provider) : null;
  const deals = latest?.last_sync_deals_count ?? data.deals_in_dna;
  const objections = latest?.last_sync_objections_count ?? data.objections_in_dna;
  const stale = days != null && days > 30;

  const numberColor =
    tone === 'green'
      ? 'text-[color:var(--g)]'
      : tone === 'amber'
        ? 'text-[color:var(--a)]'
        : tone === 'red'
          ? 'text-[color:var(--r)]'
          : 'text-[color:var(--t1)]';

  return (
    <AdminBlock
      title="Enrichment freshness"
      subtitle="Days since the last successful CRM deal enrichment."
    >
      <div
        className={cn(
          'max-w-[420px] rounded-[12px] border px-4 py-4',
          'border-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))] bg-[color:var(--s3)]',
        )}
      >
        {latest == null ? (
          <>
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">No successful sync yet</p>
            <p className={cn('mt-1.5', A_META)}>
              Run a deal sync from Settings → Integrations after connecting a CRM.
            </p>
          </>
        ) : (
          <>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p
                  className={cn(
                    'text-[36px] font-semibold tabular-nums leading-none tracking-[-0.04em]',
                    numberColor,
                  )}
                >
                  {days == null ? ADMIN_EMPTY : days}
                </p>
                <p className="mt-1.5 text-[12px] text-[color:var(--t2)]">
                  {days === 0 ? 'days — enriched today' : 'days since last enrichment'}
                </p>
              </div>
              <AdminPill tone={tone}>
                {tone === 'green' ? 'Fresh' : tone === 'amber' ? 'Aging' : 'Stale'}
              </AdminPill>
            </div>

            <dl className="mt-4 space-y-1.5 border-t border-[color:var(--line2)]/70 pt-3 text-[12.5px]">
              <div className="flex justify-between gap-2">
                <dt className="text-[color:var(--t2)]">Last enrichment</dt>
                <dd className="tabular-nums text-[color:var(--t1)]">
                  {formatSyncWhen(latest.last_sync_at)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[color:var(--t2)]">Provider</dt>
                <dd className="font-medium text-[color:var(--t1)]">
                  {brand?.label ?? latest.provider}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[color:var(--t2)]">Produced</dt>
                <dd className="tabular-nums text-[color:var(--t1)]">
                  {(deals ?? 0).toLocaleString()} deals · {(objections ?? 0).toLocaleString()}{' '}
                  objections
                </dd>
              </div>
            </dl>

            {stale ? (
              <p className="mt-3 rounded-[8px] bg-[color:var(--rt)]/20 px-3 py-2 text-[12px] leading-snug text-[color:var(--r)]">
                Refresh recommended — run a deal sync from Settings → Integrations.
              </p>
            ) : null}
          </>
        )}
      </div>
    </AdminBlock>
  );
}

function SyncHistoryTable({ data }: { data: CrmIntegrationsAnalyticsPayload }) {
  const rows = useMemo(() => {
    const fromApi = data.sync_history ?? [];
    if (fromApi.length > 0) return fromApi;
    return data.connections
      .filter((c) => c.last_sync_at)
      .map((c) => ({
        occurred_at: c.last_sync_at as string,
        provider: c.provider,
        kind: c.kind,
        status:
          classifyConnection(c) === 'error'
            ? 'failed'
            : (c.last_sync_status || 'success').toLowerCase(),
        deals_pulled: c.last_sync_deals_count,
        objections_extracted: c.last_sync_objections_count,
        events_ingested: null as number | null,
        duration_seconds: null as number | null,
      }))
      .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime())
      .slice(0, 15);
  }, [data.sync_history, data.connections]);

  return (
    <AdminBlock
      title="Sync history"
      subtitle="Recent sync runs across CRM and workspace providers — newest first."
    >
      <AdminDetailTable
        density="compact"
        scrollable
        columns={[
          { label: 'When', align: 'left' },
          { label: 'Provider', align: 'left' },
          { label: 'Status', align: 'left' },
          { label: 'Deals', align: 'right' },
          { label: 'Objections', align: 'right' },
          { label: 'Duration', align: 'right' },
        ]}
        empty="No sync runs in this period yet. Connect a CRM or workspace tool and run Sync now."
        footerLabel={
          rows.length > 0 ? `${rows.length} recent run${rows.length === 1 ? '' : 's'}` : undefined
        }
        rows={rows.map((r, i) => {
          const label =
            r.kind === 'crm' ? crmBrand(r.provider).label : wsLabel(r.provider).label;
          return {
            key: `${r.provider}-${r.occurred_at}-${i}`,
            cells: [
              <span key="w" className="tabular-nums text-[12.5px] text-[color:var(--t1)]">
                {formatSyncWhen(r.occurred_at)}
              </span>,
              <span key="p" className="text-[12.5px] font-medium text-[color:var(--t1)]">
                {label}
                <span className="ml-1.5 text-[11px] font-normal capitalize text-[color:var(--t3)]">
                  {r.kind}
                </span>
              </span>,
              <span key="s">{statusPill(r.status)}</span>,
              <span key="d" className="tabular-nums text-[12.5px] text-[color:var(--t1)]">
                {r.deals_pulled == null ? ADMIN_EMPTY : r.deals_pulled.toLocaleString()}
              </span>,
              <span key="o" className="tabular-nums text-[12.5px] text-[color:var(--t1)]">
                {r.objections_extracted == null
                  ? r.events_ingested != null
                    ? `${r.events_ingested.toLocaleString()} evt`
                    : ADMIN_EMPTY
                  : r.objections_extracted.toLocaleString()}
              </span>,
              <span key="dur" className="tabular-nums text-[12px] text-[color:var(--t2)]">
                {formatDuration(r.duration_seconds)}
              </span>,
            ],
          };
        })}
      />
    </AdminBlock>
  );
}

function WorkspaceIntegrationsPanel({
  connections,
  eventsTotal,
}: {
  connections: Conn[];
  eventsTotal: number;
}) {
  const ws = connections.filter((c) => c.kind === 'workspace');
  const newestIdx = useMemo(() => {
    let best = -1;
    let bestT = -1;
    ws.forEach((c, i) => {
      const t = c.last_sync_at ? new Date(c.last_sync_at).getTime() : -1;
      if (t >= bestT) {
        bestT = t;
        best = i;
      }
    });
    return best;
  }, [ws]);

  return (
    <AdminBlock
      title="Workspace integrations"
      subtitle="Metadata and snippets for coaching alerts — Slack, Drive, Gmail, Calendar."
    >
      {ws.length === 0 ? (
        <p className={cn('max-w-[52ch]', A_META)}>
          No workspace tools connected.{' '}
          <Link
            href="/settings/integrations"
            className="font-semibold text-[color:var(--blue)] hover:underline"
          >
            Connect in Settings → Integrations
          </Link>
        </p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {ws.map((c, i) => {
            const brand = wsLabel(c.provider);
            const ok = isHealthyConn(c);
            const events = i === newestIdx && eventsTotal > 0 ? eventsTotal : null;
            return (
              <article key={`${c.provider}-${i}`} className={CARD}>
                <div className="flex items-start gap-3">
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[11px] font-bold text-[color:var(--t1)]"
                    aria-hidden
                  >
                    {brand.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-[color:var(--t1)]">{brand.label}</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-[12px]">
                      <span
                        className="size-1.5 rounded-full"
                        style={{ background: ok ? 'var(--g)' : 'var(--r)' }}
                        aria-hidden
                      />
                      {ok ? (
                        <span className="text-[color:var(--g)]">Connected</span>
                      ) : (
                        <span className="text-[color:var(--r)]">Error</span>
                      )}
                    </p>
                  </div>
                </div>
                <dl className="mt-3 space-y-1.5 text-[12px]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[color:var(--t2)]">Last sync</dt>
                    <dd className="tabular-nums text-[color:var(--t1)]">
                      {formatSyncWhen(c.last_sync_at)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[color:var(--t2)]">Events ingested</dt>
                    <dd className="font-semibold tabular-nums text-[color:var(--t1)]">
                      {events == null ? ADMIN_EMPTY : events.toLocaleString()}
                    </dd>
                  </div>
                </dl>
                {!ok && c.last_sync_error?.trim() ? (
                  <p className="mt-2 line-clamp-2 text-[11.5px] text-[color:var(--r)]">
                    {c.last_sync_error.trim()}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </AdminBlock>
  );
}

export function CrmIntegrationsAnalyticsSection({ data, dateRange }: Props) {
  const period = analyticsRangeMetricsCaption(dateRange);

  return (
    <ViewMotion className={ADMIN_DENSE_STACK}>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          CRM & integrations ·{' '}
          <span className="font-medium text-[color:var(--t2)]">{period}</span>
        </p>
        <p className={cn('mt-1', A_META)}>
          Connection health and sync monitoring.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,420px)]">
        <CrmConnectionsCards connections={data.connections} />
        <EnrichmentFreshnessCard data={data} />
      </div>

      <SyncHistoryTable data={data} />

      <WorkspaceIntegrationsPanel
        connections={data.connections}
        eventsTotal={data.workspace_events_ingested ?? 0}
      />
    </ViewMotion>
  );
}
