'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { A_META, ViewMotion } from '@/components/analytics/analyticsUi';
import {
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  AdminMetricRow,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { buildCrmMetrics } from '@/components/analytics/adminPage/crmAnalyticsUi';
import type { CrmIntegrationsAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import { classifyConnection, formatSyncWhen } from '@/lib/analytics/crmAnalyticsDerived';
import { cn } from '@/lib/utils';

type Props = {
  data: CrmIntegrationsAnalyticsPayload;
  dateRange: AnalyticsDateRange;
};

type Conn = CrmIntegrationsAnalyticsPayload['connections'][number];

const CRM_META: Record<string, { label: string; logo: string }> = {
  hubspot: { label: 'HubSpot', logo: '/crm-icons/hubspot.svg' },
  salesforce: { label: 'Salesforce', logo: '/crm-icons/salesforce.svg' },
  followupboss: { label: 'Follow Up Boss', logo: '/crm-icons/followupboss.svg' },
  fub: { label: 'Follow Up Boss', logo: '/crm-icons/followupboss.svg' },
};

const WS_LABEL: Record<string, string> = {
  slack: 'Slack',
  google_drive: 'Google Drive',
  gdrive: 'Google Drive',
  gmail: 'Gmail',
  google_gmail: 'Gmail',
  google_calendar: 'Google Calendar',
  calendar: 'Google Calendar',
  microsoft_teams: 'Microsoft Teams',
  outlook: 'Outlook',
  google_chat: 'Google Chat',
  chat: 'Chat',
};

const CARD =
  'min-w-[200px] flex-1 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3.5';

function providerKey(provider: string): string {
  return provider.trim().toLowerCase().replace(/\s+/g, '_');
}

function crmMeta(provider: string) {
  const key = providerKey(provider);
  return CRM_META[key] ?? { label: provider, logo: '' };
}

function wsName(provider: string): string {
  const key = providerKey(provider);
  return WS_LABEL[key] ?? provider;
}

function isHealthy(c: Conn): boolean {
  return classifyConnection(c) === 'healthy';
}

function formatEnrichmentDate(iso: string | null | undefined): string {
  if (!iso) return ADMIN_EMPTY;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return ADMIN_EMPTY;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

function ProviderLogo({ src, label }: { src: string; label: string }) {
  const [ok, setOk] = useState(Boolean(src));
  if (!src || !ok) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- optional static brand mark; hide if missing
    <img
      src={src}
      alt=""
      width={20}
      height={20}
      className="size-5 shrink-0 object-contain"
      onError={() => setOk(false)}
      aria-hidden
      title={label}
    />
  );
}

function CrmConnectionsSection({ connections }: { connections: Conn[] }) {
  const crm = connections.filter((c) => c.kind === 'crm');

  return (
    <AdminBlock title="CRM connections" subtitle="Connected providers and last deal sync.">
      {crm.length === 0 ? (
        <p className={cn('max-w-[48ch]', A_META)}>
          No CRM connected.{' '}
          <Link
            href="/settings/integrations"
            className="font-semibold text-[color:var(--blue)] hover:underline"
          >
            Connect in Settings → Integrations
          </Link>
        </p>
      ) : (
        <div className="flex flex-wrap gap-3">
          {crm.map((c, i) => {
            const meta = crmMeta(c.provider);
            const ok = isHealthy(c);
            const error = c.last_sync_error?.trim() || (!ok ? c.last_sync_status || c.status : null);
            return (
              <article key={`${c.provider}-${i}`} className={CARD}>
                <div className="flex items-center gap-2.5">
                  <ProviderLogo src={meta.logo} label={meta.label} />
                  <p className="min-w-0 truncate text-sn-base font-semibold text-[color:var(--t1)]">
                    {meta.label}
                  </p>
                  <span
                    className="ml-auto size-2 shrink-0 rounded-full"
                    style={{ background: ok ? 'var(--g)' : 'var(--r)' }}
                    title={ok ? 'Healthy' : 'Error'}
                    aria-label={ok ? 'Healthy' : 'Error'}
                  />
                </div>

                {!ok && error ? (
                  <p className="mt-2 truncate text-sn-xs leading-snug text-[color:var(--r)]">
                    {error}
                  </p>
                ) : null}

                <dl className="mt-2.5 space-y-1 text-sn-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-[color:var(--t2)]">Last sync</dt>
                    <dd className="tabular-nums text-[color:var(--t1)]">
                      {formatSyncWhen(c.last_sync_at)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[color:var(--t2)]">Deals analyzed</dt>
                    <dd className="font-semibold tabular-nums text-[color:var(--t1)]">
                      {(c.last_sync_deals_count ?? 0).toLocaleString()}
                    </dd>
                  </div>
                </dl>

                <Link
                  href={`/settings/integrations?provider=${encodeURIComponent(providerKey(c.provider))}`}
                  className="mt-2.5 inline-block text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
                >
                  Sync now
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </AdminBlock>
  );
}

function EnrichmentStatusSection({ data }: { data: CrmIntegrationsAnalyticsPayload }) {
  const latest = useMemo(() => {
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
    return successful[0] ?? null;
  }, [data.connections]);

  const lastAt = latest?.last_sync_at ?? null;
  const days = daysSince(lastAt);
  const stale = days != null && days > 30;

  const deals = latest?.last_sync_deals_count ?? data.deals_in_dna ?? 0;
  const objections =
    latest?.last_sync_objections_count ??
    data.objections_in_dna ??
    data.field_intelligence?.objections?.length ??
    0;
  const matched =
    data.field_intelligence?.objections?.filter((o) => o.scenario_exists).length ?? 0;

  return (
    <AdminBlock title="CRM details" subtitle="How recent the deal notes in Company Information are.">
      <div
        className={cn(
          'rounded-[12px] border px-4 py-4',
          'border-[color:var(--line2)] bg-[color:var(--s3)]',
        )}
      >
        {lastAt == null ? (
          <>
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">No CRM details yet</p>
            <p className={cn('mt-1.5', A_META)}>
              Update deals from Settings, then Integrations, after you connect a CRM.
            </p>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sn-sm text-[color:var(--t1)]">
                Last update:{' '}
                <span className="font-semibold tabular-nums">{formatEnrichmentDate(lastAt)}</span>
              </p>
              <AdminPill tone={stale ? 'amber' : 'green'}>
                {stale ? 'Stale' : 'Up to date'}
              </AdminPill>
            </div>

            <p className="mt-2.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              <span className="tabular-nums text-[color:var(--t1)]">{deals.toLocaleString()}</span>{' '}
              deals analyzed
              <span className="mx-1.5 text-[color:var(--t3)]" aria-hidden>
                →
              </span>
              <span className="tabular-nums text-[color:var(--t1)]">
                {objections.toLocaleString()}
              </span>{' '}
              objections extracted
              <span className="mx-1.5 text-[color:var(--t3)]" aria-hidden>
                →
              </span>
              <span className="tabular-nums text-[color:var(--t1)]">{matched.toLocaleString()}</span>{' '}
              matched to scenarios
            </p>

            {stale ? (
              <p className="mt-3 text-sn-sm leading-snug text-[color:var(--a)]">
                Enrichment is {days} days old — run a sync to refresh
              </p>
            ) : (
              <p className="mt-3 text-sn-sm leading-snug text-[color:var(--g)]">Up to date</p>
            )}
          </>
        )}
      </div>
    </AdminBlock>
  );
}

function WorkspaceToolsSection({ data }: { data: CrmIntegrationsAnalyticsPayload }) {
  const ws = data.connections.filter((c) => c.kind === 'workspace');

  const eventsByProvider = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of data.sync_history ?? []) {
      if (h.kind !== 'workspace') continue;
      const key = providerKey(h.provider);
      const n = h.events_ingested ?? 0;
      if (n > 0) map.set(key, (map.get(key) ?? 0) + n);
    }
    return map;
  }, [data.sync_history]);

  return (
    <AdminBlock
      title="Workspace tools"
      subtitle="Slack, Drive, Gmail, Calendar — connection and last sync."
    >
      {ws.length === 0 ? (
        <p className={cn('max-w-[48ch]', A_META)}>
          No workspace tools connected.{' '}
          <Link
            href="/settings/integrations"
            className="font-semibold text-[color:var(--blue)] hover:underline"
          >
            Connect in Settings → Integrations
          </Link>
        </p>
      ) : (
        <AdminDetailTable
          density="compact"
          columns={[
            { label: 'Tool', align: 'left' },
            { label: 'Status', align: 'left' },
            { label: 'Last sync', align: 'left' },
            { label: 'Events', align: 'right' },
          ]}
          empty="No workspace tools connected."
          rows={ws.map((c, i) => {
            const ok = isHealthy(c);
            const key = providerKey(c.provider);
            const events = eventsByProvider.get(key);
            const neverSynced = !c.last_sync_at;
            const noEvents =
              neverSynced ||
              (events == null && (data.workspace_events_ingested ?? 0) === 0) ||
              events === 0;
            let eventsLabel: string;
            if (noEvents) {
              eventsLabel = 'No syncs yet';
            } else if (events != null) {
              eventsLabel = events.toLocaleString();
            } else if ((data.workspace_events_ingested ?? 0) > 0 && ws.length === 1) {
              eventsLabel = data.workspace_events_ingested.toLocaleString();
            } else {
              eventsLabel = ADMIN_EMPTY;
            }
            return {
              key: `${c.provider}-${i}`,
              cells: [
                <span key="n" className="text-sn-sm font-medium text-[color:var(--t1)]">
                  {wsName(c.provider)}
                </span>,
                <span key="s" className="inline-flex items-center gap-1.5 text-sn-sm">
                  <span
                    className="size-1.5 rounded-full"
                    style={{ background: ok ? 'var(--g)' : 'var(--r)' }}
                    aria-hidden
                  />
                  <span className={ok ? 'text-[color:var(--g)]' : 'text-[color:var(--r)]'}>
                    {ok ? 'Connected' : 'Error'}
                  </span>
                </span>,
                <span key="w" className="tabular-nums text-sn-sm text-[color:var(--t1)]">
                  {neverSynced ? ADMIN_EMPTY : formatSyncWhen(c.last_sync_at)}
                </span>,
                <span key="e" className="tabular-nums text-sn-sm text-[color:var(--t1)]">
                  {eventsLabel}
                </span>,
              ],
            };
          })}
        />
      )}
    </AdminBlock>
  );
}

export function CrmIntegrationsAnalyticsSection({ data }: Props) {
  return (
    <ViewMotion className="space-y-4">
      <AdminMetricRow metrics={buildCrmMetrics(data)} />
      <CrmConnectionsSection connections={data.connections} />
      <EnrichmentStatusSection data={data} />
      <WorkspaceToolsSection data={data} />
    </ViewMotion>
  );
}
