/**
 * Workspace integration API (Google Drive, Slack, Gmail).
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const BASE = `${API_BASE}/api/workspace`

export type WorkspaceProviderId =
  | 'google_drive'
  | 'google_gmail'
  | 'google_calendar'
  | 'google_chat'
  | 'slack'
  | 'outlook'
  | 'microsoft_teams'
  | 'hubspot'
  | 'salesforce'
  | 'followupboss'
  | 'notion'
export type SyncMode = 'pull' | 'webhook' | 'hybrid'

/** Providers that must complete OAuth via /api/workspace, not /api/crm */
export const WORKSPACE_OAUTH_PROVIDER_IDS = new Set<WorkspaceProviderId>([
  'google_drive',
  'google_gmail',
  'google_calendar',
  'google_chat',
  'slack',
  'outlook',
  'microsoft_teams',
])

/** CRM providers — admin/org only; reps connect personal workspace apps separately. */
export const WORKSPACE_CRM_PROVIDER_IDS = new Set<WorkspaceProviderId>([
  'hubspot',
  'salesforce',
  'followupboss',
])

export function isWorkspaceOAuthProvider(provider: string): provider is WorkspaceProviderId {
  return WORKSPACE_OAUTH_PROVIDER_IDS.has(provider as WorkspaceProviderId)
}

/** OAuth completed via /api/workspace (workspace tools cards), including org CRM connectors. */
export function isWorkspaceOAuthCallbackProvider(provider: string): provider is WorkspaceProviderId {
  if (WORKSPACE_OAUTH_PROVIDER_IDS.has(provider as WorkspaceProviderId)) return true
  return provider === 'hubspot' || provider === 'salesforce'
}

/** Full workspace tools catalog (matches API WORKSPACE_PROVIDERS). */
export const WORKSPACE_SETTINGS_PROVIDER_IDS: WorkspaceProviderId[] = [
  'google_drive',
  'google_gmail',
  'google_calendar',
  'google_chat',
  'slack',
  'outlook',
  'microsoft_teams',
  'hubspot',
  'salesforce',
  'followupboss',
]

const REP_WORKSPACE_TOOL_IDS = new Set<WorkspaceProviderId>([
  'google_drive',
  'google_gmail',
  'google_calendar',
  'google_chat',
  'slack',
  'outlook',
  'microsoft_teams',
])

export function workspaceSettingsCatalog(repView: boolean): WorkspaceProviderId[] {
  if (repView) {
    return WORKSPACE_SETTINGS_PROVIDER_IDS.filter((id) => REP_WORKSPACE_TOOL_IDS.has(id))
  }
  return [...WORKSPACE_SETTINGS_PROVIDER_IDS]
}

export interface WorkspaceProviderInfo {
  id: WorkspaceProviderId
  name: string
  auth_type: string
  description: string
  sync_modes: SyncMode[]
  logo_url?: string | null
}

export interface WorkspaceConnection {
  id: string
  organization_id: string
  provider: WorkspaceProviderId
  connection_kind: string
  status: string
  watch_enabled: boolean
  sync_mode: SyncMode
  mcp_server_id?: string | null
  last_sync_at?: string | null
  last_sync_status?: string | null
  last_sync_error?: string | null
  created_at: string
  updated_at: string
}

type RequestOpts = { token: string; repView?: boolean }

async function authFetch(path: string, token: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error((err as { detail?: string }).detail || res.statusText)
  }
  return res.json()
}

export async function getWorkspaceProviders({ token, repView }: RequestOpts) {
  const qs = repView ? '?scope=rep' : ''
  return authFetch(`/providers${qs}`, token) as Promise<{ providers: WorkspaceProviderInfo[] }>
}

export async function getWorkspaceConnections({ token }: RequestOpts) {
  return authFetch('/connections', token) as Promise<{ connections: WorkspaceConnection[] }>
}

export async function getWorkspaceOAuthUrl(provider: WorkspaceProviderId, { token }: RequestOpts) {
  return authFetch(`/connections/${provider}/oauth/url`, token) as Promise<{ url: string; state: string }>
}

export async function completeWorkspaceOAuth(
  provider: WorkspaceProviderId,
  code: string,
  state: string,
  { token }: RequestOpts,
) {
  return authFetch(`/connections/${provider}/oauth/callback`, token, {
    method: 'POST',
    body: JSON.stringify({ code, state }),
  }) as Promise<WorkspaceConnection>
}

export async function connectWorkspaceApiKey(
  provider: WorkspaceProviderId,
  apiKey: string,
  { token }: RequestOpts,
) {
  return authFetch(`/connections/${provider}/connect`, token, {
    method: 'POST',
    body: JSON.stringify({ api_key: apiKey }),
  }) as Promise<WorkspaceConnection>
}

export async function updateWorkspaceConnection(
  provider: WorkspaceProviderId,
  body: { watch_enabled?: boolean; sync_mode?: SyncMode },
  { token }: RequestOpts,
) {
  return authFetch(`/connections/${provider}`, token, {
    method: 'PATCH',
    body: JSON.stringify(body),
  }) as Promise<WorkspaceConnection>
}

export async function disconnectWorkspace(provider: WorkspaceProviderId, { token }: RequestOpts) {
  return authFetch(`/connections/${provider}`, token, { method: 'DELETE' })
}

export async function triggerWorkspaceSync(provider: WorkspaceProviderId, { token }: RequestOpts) {
  return authFetch(`/connections/${provider}/sync`, token, { method: 'POST' })
}

export interface WorkspaceIngestEventItem {
  id: string
  provider: string
  event_type: string
  occurred_at?: string | null
  actor_email?: string | null
  snippet?: string | null
  channel_name?: string | null
}

export interface WorkspaceSyncRunInfo {
  id: string
  status: string
  events_ingested: number
  error_message?: string | null
  finished_at?: string | null
}

export interface WorkspaceSyncResult {
  sync_run: WorkspaceSyncRunInfo | null
  events: WorkspaceIngestEventItem[]
}

export async function getLatestWorkspaceSyncResult(
  provider: WorkspaceProviderId,
  { token }: RequestOpts,
) {
  return authFetch(`/connections/${provider}/sync/latest`, token) as Promise<WorkspaceSyncResult>
}

export type WorkspaceSyncOutcome = {
  status: 'success' | 'failed' | 'timeout'
  eventsIngested: number
  error?: string | null
  events: WorkspaceIngestEventItem[]
}

export const WORKSPACE_OAUTH_RETURN_PREFIX = 'workspace_oauth_return_to_'

export interface TeamMemberProviderStatus {
  status: string
  last_sync_at?: string | null
  label: string
}

export interface TeamMemberConnectionStatus {
  profile_id: string
  full_name: string
  email: string
  role: string
  providers: Record<string, TeamMemberProviderStatus>
  connected_count: number
  missing_count: number
  missing_providers: string[]
  is_fully_connected: boolean
  connection_bucket: string
}

export interface TeamConnectionStatusResponse {
  required_providers: string[]
  required_provider_labels: string[]
  members: TeamMemberConnectionStatus[]
  summary: {
    total_reps: number
    fully_connected: number
    partial: number
    none_connected: number
    required_count: number
  }
}

export async function getTeamWorkspaceConnectionStatus({ token }: RequestOpts) {
  return authFetch('/team-connection-status', token) as Promise<TeamConnectionStatusResponse>
}

export interface RepWorkspaceConnectDraft {
  profile_id: string
  rep_name: string
  rep_email: string
  missing_providers: string[]
  missing_provider_labels: string[]
  title: string
  body: string
  action_url: string
  action_label: string
}

export async function getRepWorkspaceConnectDraft({
  token,
  profileId,
}: RequestOpts & { profileId: string }) {
  return authFetch(
    `/notify-rep-connect/${encodeURIComponent(profileId)}/draft`,
    token,
  ) as Promise<RepWorkspaceConnectDraft>
}

export async function notifyRepWorkspaceConnect({
  token,
  profileId,
  title,
  body,
}: RequestOpts & { profileId: string; title?: string; body?: string }) {
  return authFetch(`/notify-rep-connect/${encodeURIComponent(profileId)}`, token, {
    method: 'POST',
    body: JSON.stringify({ title, body }),
  }) as Promise<{ ok: boolean; message: string; missing_providers: string[] }>
}
