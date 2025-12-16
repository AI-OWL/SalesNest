/**
 * CRM API Client
 *
 * All functions require authentication token.
 * Uses centralized auth-aware fetch for consistent token handling.
 */
import type {
  CRMProvider,
  CRMConnection,
  CRMConnectionListResponse,
  CRMProvidersResponse,
  CRMOAuthURLResponse,
  CRMSyncProgress,
} from '@/types'
import { api, authSSE } from '@/lib/api'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

/**
 * Required options for all API calls
 */
interface FetchOptions {
  /** Authentication token - required for all calls */
  token: string
}

/**
 * List all available CRM providers.
 */
export async function getProviders(
  options: FetchOptions
): Promise<CRMProvidersResponse> {
  const { data, error } = await api.get<CRMProvidersResponse>('/api/crm/providers')

  if (error) {
    throw new Error(error)
  }

  return data || { providers: [] }
}

/**
 * List all CRM connections for the organization.
 */
export async function getConnections(
  options: FetchOptions
): Promise<CRMConnectionListResponse> {
  const { data, error } = await api.get<CRMConnectionListResponse>('/api/crm/connections')

  if (error) {
    throw new Error(error)
  }

  return data || { connections: [] }
}

/**
 * Get a specific CRM connection.
 */
export async function getConnection(
  provider: CRMProvider,
  options: FetchOptions
): Promise<CRMConnection> {
  const { data, error } = await api.get<CRMConnection>(`/api/crm/connections/${provider}`)

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('Connection not found')
  }

  return data
}

/**
 * Get OAuth authorization URL for a provider.
 */
export async function getOAuthURL(
  provider: CRMProvider,
  options: FetchOptions
): Promise<CRMOAuthURLResponse> {
  const { data, error } = await api.get<CRMOAuthURLResponse>(
    `/api/crm/connections/${provider}/oauth/url`
  )

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('Failed to get OAuth URL')
  }

  return data
}

/**
 * Complete OAuth callback with code and state.
 */
export async function completeOAuthCallback(
  provider: CRMProvider,
  code: string,
  state: string,
  options: FetchOptions
): Promise<CRMConnection> {
  const { data, error } = await api.post<CRMConnection>(
    `/api/crm/connections/${provider}/oauth/callback`,
    { code, state }
  )

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('OAuth callback failed')
  }

  return data
}

/**
 * Connect with API key (for Follow Up Boss).
 */
export async function connectWithAPIKey(
  provider: CRMProvider,
  apiKey: string,
  options: FetchOptions
): Promise<CRMConnection> {
  const { data, error } = await api.post<CRMConnection>(
    `/api/crm/connections/${provider}/connect`,
    { api_key: apiKey }
  )

  if (error) {
    throw new Error(error)
  }

  if (!data) {
    throw new Error('Connection failed')
  }

  return data
}

/**
 * Disconnect a CRM integration.
 */
export async function disconnectCRM(
  provider: CRMProvider,
  options: FetchOptions
): Promise<void> {
  const { error } = await api.delete(`/api/crm/connections/${provider}`)

  if (error) {
    throw new Error(error)
  }
}

/**
 * Sync leads from a CRM provider.
 * Returns a cancel function to abort the sync.
 */
export function syncLeads(
  provider: CRMProvider,
  options: FetchOptions & {
    limit?: number
    onProgress: (event: CRMSyncProgress) => void
    onError: (error: string) => void
    onComplete: () => void
  }
): () => void {
  const { token, limit, onProgress, onError, onComplete } = options

  const url = new URL(`${API_URL}/api/crm/connections/${provider}/sync`)
  if (limit) {
    url.searchParams.set('limit', limit.toString())
  }

  // Use fetch with streaming for SSE
  const controller = new AbortController()

  fetch(url.toString(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok) {
        const error = await response.json()
        onError(error.detail || 'Sync failed')
        return
      }

      const reader = response.body?.getReader()
      if (!reader) {
        onError('No response body')
        return
      }

      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6)) as CRMSyncProgress
              onProgress(data)

              if (data.type === 'complete') {
                onComplete()
              } else if (data.type === 'error') {
                onError(data.message || 'Sync error')
              }
            } catch (e) {
              console.error('Failed to parse SSE data:', e)
            }
          }
        }
      }
    })
    .catch((error) => {
      if (error.name !== 'AbortError') {
        onError(error.message || 'Sync failed')
      }
    })

  // Return cancel function
  return () => controller.abort()
}

/**
 * Get sync status for a connection.
 */
export async function getSyncStatus(
  provider: CRMProvider,
  options: FetchOptions
): Promise<{
  status: string
  last_sync_at?: string
  last_sync_status?: string
  last_sync_leads_count: number
  last_sync_error?: string
  is_syncing: boolean
}> {
  const { data, error } = await api.get<{
    status: string
    last_sync_at?: string
    last_sync_status?: string
    last_sync_leads_count: number
    last_sync_error?: string
    is_syncing: boolean
  }>(`/api/crm/connections/${provider}/sync/status`)

  if (error) {
    throw new Error(error)
  }

  return data || {
    status: 'unknown',
    last_sync_leads_count: 0,
    is_syncing: false,
  }
}
