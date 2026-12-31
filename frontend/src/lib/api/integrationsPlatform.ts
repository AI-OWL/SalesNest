import { api } from '@/lib/api/authFetch'
import { useAuthStore } from '@/store/authStore'

export type IntegrationStatus =
  | 'not_connected'
  | 'connected'
  | 'syncing'
  | 'disconnected'
  | 'error'

export type IntegrationCategory =
  | 'crm'
  | 'call_recorders'
  | 'calendars'
  | 'messaging'
  | 'knowledge'
  | 'lms'
  | 'identity'
  | 'mcp'

export interface IntegrationKpis {
  available: number
  connected: number
  syncing_issues: number
  deals_and_calls_synced: number
}

export interface IntegrationItem {
  provider: string
  name: string
  description: string
  category: IntegrationCategory | string
  auth_scope: string
  auth_type: string
  capabilities: string[]
  status: IntegrationStatus
  live: boolean
  last_synced_at: string | null
  last_health_check_at: string | null
  error_message: string | null
  config_json: Record<string, unknown>
  engine: string
  engine_provider: string | null
}

export interface IntegrationListResponse {
  kpis: IntegrationKpis
  items: IntegrationItem[]
  mcp_endpoint: string
  generated_at: string
}

export interface IntegrationConnectResponse {
  provider: string
  auth_type: string
  url?: string | null
  state?: string | null
  status: IntegrationStatus
  message?: string | null
}

export interface IntegrationEvent {
  id: string
  provider: string
  external_event_id: string
  event_type: string
  status: string
  error_message: string | null
  received_at: string
  processed_at: string | null
}

export interface McpKey {
  id: string
  name: string
  key_prefix: string
  scopes: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
  plaintext_key?: string | null
}

export interface IntegrationAuditItem {
  id: string
  actor_id: string | null
  actor_label: string | null
  action: string
  provider_or_tool: string | null
  status: string
  metadata_json: Record<string, unknown>
  created_at: string
}

const LIST_TIMEOUT_MS = 3000

export async function fetchIntegrations(params: {
  search?: string
  category?: string
  status?: string
}): Promise<IntegrationListResponse> {
  const qs = new URLSearchParams()
  if (params.search) qs.set('search', params.search)
  if (params.category && params.category !== 'all') qs.set('category', params.category)
  if (params.status && params.status !== 'all') qs.set('status', params.status)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const token = await useAuthStore.getState().getToken()
  if (!token) throw new Error('Not authenticated')
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), LIST_TIMEOUT_MS)
  try {
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
    const response = await fetch(`${base}/api/integrations${suffix}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
    if (!response.ok) {
      let detail = `Request failed with status ${response.status}`
      try {
        const body = (await response.json()) as { detail?: string }
        if (typeof body.detail === 'string') detail = body.detail
      } catch {
        /* keep status text */
      }
      throw new Error(detail)
    }
    return (await response.json()) as IntegrationListResponse
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Unavailable (Retry)')
    }
    throw err instanceof Error ? err : new Error('Unavailable')
  } finally {
    window.clearTimeout(timer)
  }
}

export async function connectIntegration(provider: string, apiKey?: string) {
  const res = await api.post<IntegrationConnectResponse>(`/api/integrations/${provider}/connect`, {
    api_key: apiKey,
  })
  if (res.error || !res.data) throw new Error(res.error || 'Connect failed')
  return res.data
}

export async function syncIntegration(provider: string) {
  const res = await api.post<IntegrationItem>(`/api/integrations/${provider}/sync`)
  if (res.error || !res.data) throw new Error(res.error || 'Sync failed')
  return res.data
}

export async function disconnectIntegration(provider: string) {
  const res = await api.delete<{ ok: boolean }>(`/api/integrations/${provider}`)
  if (res.error) throw new Error(res.error)
}

export async function updateIntegrationSettings(
  provider: string,
  body: Record<string, unknown>,
) {
  const res = await api.patch<IntegrationItem>(`/api/integrations/${provider}/settings`, body)
  if (res.error || !res.data) throw new Error(res.error || 'Could not save settings')
  return res.data
}

export async function fetchIntegrationEvents(provider: string) {
  const res = await api.get<{ events: IntegrationEvent[] }>(
    `/api/integrations/${provider}/events`,
  )
  if (res.error || !res.data) throw new Error(res.error || 'Could not load sync log')
  return res.data.events
}

export async function fetchMcpKeys() {
  const res = await api.get<{ keys: McpKey[]; endpoint: string }>('/api/integrations/mcp/keys')
  if (res.error || !res.data) throw new Error(res.error || 'Could not load MCP keys')
  return res.data
}

export async function createMcpKey(name: string, scopes: 'read_only' | 'read_write') {
  const res = await api.post<McpKey>('/api/integrations/mcp/keys', { name, scopes })
  if (res.error || !res.data) throw new Error(res.error || 'Could not create key')
  return res.data
}

export async function revokeMcpKey(id: string) {
  const res = await api.delete<{ ok: boolean }>(`/api/integrations/mcp/keys/${id}`)
  if (res.error) throw new Error(res.error)
}

export async function fetchIntegrationAudit() {
  const res = await api.get<{ items: IntegrationAuditItem[] }>('/api/integrations/mcp/audit')
  if (res.error || !res.data) throw new Error(res.error || 'Could not load audit log')
  return res.data.items
}
