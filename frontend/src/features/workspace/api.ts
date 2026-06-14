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

type RequestOpts = { token: string }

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

export async function getWorkspaceProviders({ token }: RequestOpts) {
  return authFetch('/providers', token) as Promise<{ providers: WorkspaceProviderInfo[] }>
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

export const WORKSPACE_OAUTH_RETURN_PREFIX = 'workspace_oauth_return_to_'
