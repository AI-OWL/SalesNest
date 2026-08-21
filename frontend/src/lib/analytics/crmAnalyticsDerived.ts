import type { CrmIntegrationsAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AnalyticsTone } from '@/components/analytics/analyticsUi';

export type CrmConnectionRow = CrmIntegrationsAnalyticsPayload['connections'][number];

export type ConnectionHealth = 'healthy' | 'warning' | 'error' | 'inactive';

export type ConnectionHealthBucket = {
  health: ConnectionHealth;
  label: string;
  count: number;
  connections: {
    key: string;
    kind: string;
    provider: string;
    status: string;
    detail: string;
  }[];
};

export type CrmSyncSummary = {
  connectedCrms: number;
  connectedWorkspaces: number;
  dealsInDna: number;
  objectionsInDna: number;
  syncErrors: number;
  syncSuccessRate: number | null;
  workspaceSyncRuns: number;
  workspaceEventsIngested: number;
  totalConnections: number;
  healthyConnections: number;
  problemConnections: number;
};

export type SyncActivityPoint = {
  label: string;
  date: string;
  runs: number;
  failures: number;
  eventsIngested: number;
};

export function classifyConnection(c: CrmConnectionRow): ConnectionHealth {
  const status = (c.status || '').toLowerCase();
  const syncStatus = (c.last_sync_status || '').toLowerCase();
  const hasError = Boolean(c.last_sync_error?.trim());

  if (status === 'error' || status === 'failed' || syncStatus === 'failed' || syncStatus === 'error' || hasError) {
    return 'error';
  }
  if (status === 'connected' || status === 'syncing' || status === 'active') {
    if (syncStatus === 'failed' || syncStatus === 'partial') return 'warning';
    return 'healthy';
  }
  if (status === 'disconnected' || status === 'inactive') return 'inactive';
  return 'warning';
}

export function connectionTone(health: ConnectionHealth): AnalyticsTone {
  if (health === 'healthy') return 'green';
  if (health === 'error') return 'red';
  if (health === 'warning') return 'amber';
  return 'neutral';
}

export function healthFill(health: ConnectionHealth): string {
  if (health === 'healthy') return 'var(--g)';
  if (health === 'error') return 'var(--r)';
  if (health === 'warning') return 'var(--a)';
  return 'var(--t3)';
}

export function connectionDetail(c: CrmConnectionRow): string {
  if (c.last_sync_error?.trim()) return c.last_sync_error.trim();
  if (c.kind === 'crm') {
    const deals = c.last_sync_deals_count ?? 0;
    const objections = c.last_sync_objections_count ?? 0;
    if (deals > 0 || objections > 0) {
      return `${deals} deals · ${objections} objections in Company DNA`;
    }
  }
  if (c.last_sync_status?.trim()) return c.last_sync_status.trim();
  return 'No sync history yet';
}

export function buildCrmSyncSummary(data: CrmIntegrationsAnalyticsPayload): CrmSyncSummary {
  const buckets = buildConnectionHealthBuckets(data.connections);
  const healthy = buckets.find((b) => b.health === 'healthy')?.count ?? 0;

  return {
    connectedCrms: data.connected_crms,
    connectedWorkspaces: data.connected_workspaces,
    dealsInDna: data.deals_in_dna,
    objectionsInDna: data.objections_in_dna,
    syncErrors: data.sync_errors,
    syncSuccessRate: data.sync_success_rate,
    workspaceSyncRuns: data.workspace_sync_runs,
    workspaceEventsIngested: data.workspace_events_ingested,
    totalConnections: data.connections.length,
    healthyConnections: healthy,
    problemConnections: data.connections.length - healthy,
  };
}

export function buildConnectionHealthBuckets(
  connections: CrmConnectionRow[],
): ConnectionHealthBucket[] {
  const order: ConnectionHealth[] = ['error', 'warning', 'healthy', 'inactive'];
  const labels: Record<ConnectionHealth, string> = {
    error: 'Needs attention',
    warning: 'Degraded',
    healthy: 'Healthy',
    inactive: 'Inactive',
  };

  const grouped = new Map<ConnectionHealth, ConnectionHealthBucket>();
  for (const health of order) {
    grouped.set(health, { health, label: labels[health], count: 0, connections: [] });
  }

  connections.forEach((c, idx) => {
    const health = classifyConnection(c);
    const bucket = grouped.get(health)!;
    bucket.count += 1;
    bucket.connections.push({
      key: `${c.kind}-${c.provider}-${idx}`,
      kind: c.kind === 'crm' ? 'CRM' : 'Workspace',
      provider: c.provider,
      status: c.status,
      detail: connectionDetail(c),
    });
  });

  return order.map((h) => grouped.get(h)!).filter((b) => b.count > 0);
}

export function buildSyncActivitySeries(data: CrmIntegrationsAnalyticsPayload): SyncActivityPoint[] {
  return data.sync_runs_per_day.map((d) => ({
    label: d.date.slice(5),
    date: d.date,
    runs: d.runs,
    failures: d.failures,
    eventsIngested: d.events_ingested,
  }));
}

export function formatSyncWhen(iso?: string | null): string {
  if (!iso) return 'None';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'None';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function connectionDnaDetail(c: CrmConnectionRow): string {
  if (c.kind !== 'crm') {
    return c.last_sync_error?.trim() || c.last_sync_status?.trim() || 'None';
  }
  const deals = c.last_sync_deals_count ?? 0;
  const objections = c.last_sync_objections_count ?? 0;
  if (c.last_sync_error?.trim()) return c.last_sync_error.trim();
  if (deals > 0 || objections > 0) return `${deals} deals · ${objections} objections`;
  return c.last_sync_status?.trim() || 'Run sync to populate Company DNA';
}
