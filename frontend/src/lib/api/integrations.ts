import type { CRMConnection, CRMProvider, CRMProviderInfo } from '@/types'
import type {
  ComingSoonItem,
  Integration,
  IntegrationFeature,
  IntegrationStatus,
  IntegrationsPageData,
  IntegrationsMetrics,
  LeadsMetricStatus,
  SyncEvent,
} from '@/lib/types/integrations'

const DAY_MS = 86400000

export function formatIntegrationTimeAgo(iso?: string | null): string {
  if (!iso) return 'Never'
  const date = new Date(iso)
  const now = new Date()
  const diff = Math.abs(now.getTime() - date.getTime())
  const mins = Math.floor(diff / (1000 * 60))
  const hrs = Math.floor(diff / (1000 * 60 * 60))
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

function daysSince(iso?: string | null): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  return Math.floor((Date.now() - t) / DAY_MS)
}

function isStaleSync(iso?: string | null): boolean {
  const d = daysSince(iso)
  return d !== null && d > 7
}

const BRAND: Record<
  CRMProvider,
  { initials: string; logoColor: string; logoBg: string; logoBorder: string }
> = {
  hubspot: { initials: 'HS', logoColor: '#E8601C', logoBg: '#FFF4E8', logoBorder: 'rgba(232, 96, 28, 0.25)' },
  salesforce: { initials: 'SF', logoColor: '#00A1E0', logoBg: '#EEF5FF', logoBorder: 'rgba(0, 161, 224, 0.22)' },
  followupboss: { initials: 'FU', logoColor: '#B42318', logoBg: '#FEF3F2', logoBorder: 'rgba(180, 35, 24, 0.2)' },
}

const DEFAULT_FEATURES: Record<CRMProvider, IntegrationFeature[]> = {
  hubspot: [
    { label: 'Lost deal reasons → objection drills', unlocked: false, needsConfig: true },
    { label: 'Pipeline health vs rep activity', unlocked: false },
    { label: 'Buyer language from real emails', unlocked: false },
  ],
  salesforce: [
    { label: 'Opportunity stages in coaching scenarios', unlocked: false },
    { label: 'Account research briefs for AE prep', unlocked: false },
    { label: 'Forecast risk signals in simulations', unlocked: false },
  ],
  followupboss: [
    { label: 'Speed-to-lead coaching prompts', unlocked: false },
    { label: 'Listing & buyer journey context', unlocked: false },
    { label: 'Team leaderboards from CRM tasks', unlocked: false },
  ],
}

function featuresFor(provider: CRMProvider, connected: boolean, dealsSynced: number): IntegrationFeature[] {
  return DEFAULT_FEATURES[provider].map((f) => {
    if (!connected) {
      return { ...f, unlocked: false, needsConfig: false }
    }
    if (f.needsConfig) {
      return { ...f, unlocked: false, needsConfig: dealsSynced === 0 }
    }
    return { ...f, unlocked: dealsSynced > 0, needsConfig: false }
  })
}

/**
 * Truly unavailable connectors. Do not list workspace-live apps here
 * (Gmail, Slack, Drive, HubSpot, Salesforce, …) — those render in
 * Workspace tools / CRM with real connection status.
 */
export const COMING_SOON_DEFAULT: ComingSoonItem[] = [
  {
    id: 'pipedrive',
    name: 'Pipedrive',
    initials: 'PD',
    color: '#1A1A2E',
    bg: '#F1F5F9',
    desc: 'Deals, stages, and lost reasons for reps.',
  },
  {
    id: 'zoho',
    name: 'Zoho CRM',
    initials: 'ZH',
    color: '#0D3B66',
    bg: '#EFF6FF',
    desc: 'Multi-module CRM sync for global teams.',
  },
  {
    id: 'outreach',
    name: 'Outreach',
    initials: 'OR',
    color: '#5B21B6',
    bg: '#F5F3FF',
    desc: 'Sequences + replies for outbound coaching.',
  },
]

/** Map coming-soon marketing ids → live workspace provider ids. */
const COMING_SOON_TO_WORKSPACE: Record<string, string[]> = {
  gmail: ['google_gmail'],
  google_gmail: ['google_gmail'],
  slack: ['slack'],
  hubspot: ['hubspot'],
  salesforce: ['salesforce'],
  followupboss: ['followupboss'],
}

/**
 * Drop "coming soon" tiles that are already live as workspace/CRM providers
 * or already connected (prevents Gmail showing connected above and coming soon below).
 */
export function filterComingSoonAgainstLive(input: {
  comingSoon: ComingSoonItem[]
  liveProviderIds: Iterable<string>
  connectedProviderIds: Iterable<string>
}): ComingSoonItem[] {
  const live = new Set([...input.liveProviderIds].map((id) => id.toLowerCase()))
  const connected = new Set([...input.connectedProviderIds].map((id) => id.toLowerCase()))
  return input.comingSoon.filter((item) => {
    const id = item.id.toLowerCase()
    if (live.has(id) || connected.has(id)) return false
    const aliases = COMING_SOON_TO_WORKSPACE[id] ?? []
    if (aliases.some((a) => live.has(a) || connected.has(a))) return false
    // Name collision e.g. "Gmail" vs provider label
    const name = item.name.trim().toLowerCase()
    if (name === 'gmail' && (live.has('google_gmail') || connected.has('google_gmail'))) return false
    return true
  })
}

function buildActivityLog(
  connections: CRMConnection[],
  providers: CRMProviderInfo[],
): SyncEvent[] {
  const events: SyncEvent[] = []
  for (const conn of connections) {
    const name = providers.find((p) => p.id === conn.provider)?.name ?? conn.provider
    if (conn.created_at) {
      events.push({
        id: `${conn.provider}-connected`,
        type: 'connected',
        title: `${name} connected`,
        description: 'CRM linked to your workspace.',
        occurredAt: conn.created_at,
        severity: 'info',
      })
    }
    if (conn.last_sync_at) {
      const stale = isStaleSync(conn.last_sync_at)
      events.push({
        id: `${conn.provider}-sync`,
        type: stale ? 'overdue' : 'sync_complete',
        title: stale ? `${name} sync overdue` : `${name} sync complete`,
        description: stale
          ? 'Run a sync to refresh deals and objections for coaching.'
          : `${conn.last_sync_deals_count ?? 0} deals · ${conn.last_sync_objections_count ?? 0} objections in Company Information.`,
        occurredAt: conn.last_sync_at,
        severity: stale ? 'warning' : 'success',
        pill: stale ? 'Action needed' : 'Success',
      })
    }
  }
  return events.sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  )
}

function buildMetrics(
  integrations: Integration[],
  connections: CRMConnection[],
): IntegrationsMetrics {
  const healthy = integrations.filter((i) => i.status === 'connected')
  const needsAttention = integrations.filter((i) => i.status === 'connected_warning')
  const disconnected = integrations.filter((i) => i.status === 'disconnected')

  const healthyNames = healthy.map((i) => i.name)
  const connectedName =
    healthy.length === 0
      ? needsAttention.length > 0
        ? `${needsAttention.length} need attention`
        : 'None'
      : healthy.length === 1
        ? `${healthyNames[0]} — active`
        : `${healthyNames[0]} +${healthy.length - 1}`

  const activeConnections = connections.filter(
    (c) => c.status === 'connected' || c.status === 'syncing',
  )
  const leadsMapped = activeConnections.reduce((s, c) => s + (c.last_sync_deals_count || 0), 0)
  const dealCapable = activeConnections.filter(
    (c) => c.provider === 'hubspot' || c.provider === 'salesforce',
  )
  const hasConnectedNoDeals = dealCapable.some((c) => (c.last_sync_deals_count || 0) === 0)
  const leadsStatus: LeadsMetricStatus =
    healthy.length === 0 && needsAttention.length === 0
      ? 'empty'
      : hasConnectedNoDeals
        ? 'warning'
        : 'good'

  const pendingItems = [...needsAttention, ...disconnected]
  const pendingNames =
    pendingItems.length === 0
      ? ''
      : pendingItems
          .map((i) => i.name)
          .slice(0, 3)
          .join(' · ')

  const syncedToday = connections.filter((c) => {
    const t = c.last_sync_at || c.created_at
    if (!t) return false
    return Date.now() - new Date(t).getTime() < DAY_MS
  }).length

  return {
    connected: healthy.length,
    connectedName,
    leadsMapped,
    leadsStatus,
    pendingSetup: pendingItems.length,
    pendingNames,
    syncedToday,
  }
}

function mapProviderToIntegration(
  provider: CRMProviderInfo,
  connection: CRMConnection | undefined,
  opts: { connectingId: string | null; syncingId: string | null },
): Integration {
  const id = provider.id
  const b = BRAND[id]
  const isConnecting = opts.connectingId === id
  const isSyncing = opts.syncingId === id || connection?.status === 'syncing'

  const liveConnected =
    !!connection &&
    (connection.status === 'connected' || connection.status === 'syncing' || isConnecting)

  const lastIso = connection?.last_sync_at ?? null
  const stale = liveConnected && isStaleSync(lastIso)
  const staleDays = daysSince(lastIso)
  const dealsSynced = connection?.last_sync_deals_count ?? 0

  let status: IntegrationStatus = 'disconnected'
  if (liveConnected && stale) status = 'connected_warning'
  else if (liveConnected) status = 'connected'
  else status = 'disconnected'

  const features = featuresFor(
    id,
    !!connection && (connection.status === 'connected' || connection.status === 'syncing'),
    dealsSynced,
  )

  const statsExplainer: string | undefined = !liveConnected
    ? 'Connect to pull deals, objections, and pipeline intelligence into Company Information.'
    : undefined

  const leadsCountDisconnected = liveConnected ? dealsSynced : null

  return {
    id,
    name: provider.name,
    logoInitials: b.initials,
    logoColor: b.logoColor,
    logoBg: b.logoBg,
    logoBorder: b.logoBorder,
    status,
    description: provider.description,
    lastSyncAt: lastIso,
    lastSyncAgo: formatIntegrationTimeAgo(lastIso ?? undefined),
    leadsCount: leadsCountDisconnected,
    leadsLabel: liveConnected ? 'Deals synced' : 'Deals available (CRM)',
    features,
    syncWarning:
      stale && liveConnected
        ? `Sync is stale — ${staleDays ?? 'several'} days old. Fresh data improves Hatch coaching quality. Run a sync now to update objections and pipeline data.`
        : undefined,
    isStale: !!(liveConnected && stale),
    statsExplainer,
    isApiKeyProvider: provider.auth_type === 'api_key',
  }
}

export interface BuildIntegrationsInput {
  providers: CRMProviderInfo[]
  connections: CRMConnection[]
  connectingId: string | null
  syncingId: string | null
}

/**
 * Builds the integrations marketing/settings view from live CRM store data.
 */
export function buildIntegrationsPageData(input: BuildIntegrationsInput): IntegrationsPageData {
  const { providers, connections, connectingId, syncingId } = input
  const integrations = providers.map((p) => {
    const c = connections.find((x) => x.provider === p.id)
    return mapProviderToIntegration(p, c, { connectingId, syncingId })
  })
  const metrics = buildMetrics(integrations, connections)

  return {
    metrics,
    integrations,
    comingSoon: COMING_SOON_DEFAULT,
    activityLog: buildActivityLog(connections, providers),
  }
}

/** Standalone mock for tests / previews */
export function fetchIntegrationsDataMock(): IntegrationsPageData {
  const providers: CRMProviderInfo[] = [
    {
      id: 'hubspot',
      name: 'HubSpot',
      auth_type: 'oauth2',
      description: 'Marketing, sales, and service hub.',
    },
    {
      id: 'salesforce',
      name: 'Salesforce',
      auth_type: 'oauth2',
      description: 'CRM and Revenue Cloud.',
    },
    {
      id: 'followupboss',
      name: 'Follow Up Boss',
      auth_type: 'api_key',
      description: 'Real estate CRM.',
    },
  ]
  const twentyFiveDaysAgo = new Date(Date.now() - 25 * DAY_MS).toISOString()
  const connections: CRMConnection[] = [
    {
      id: '1',
      organization_id: 'org',
      provider: 'hubspot',
      status: 'connected',
      last_sync_at: twentyFiveDaysAgo,
      last_sync_status: 'success',
      last_sync_leads_count: 0,
      last_sync_deals_count: 42,
      last_sync_objections_count: 12,
      created_at: twentyFiveDaysAgo,
      updated_at: twentyFiveDaysAgo,
    },
  ]
  return buildIntegrationsPageData({
    providers,
    connections,
    connectingId: null,
    syncingId: null,
  })
}
