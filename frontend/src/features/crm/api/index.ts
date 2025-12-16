/**
 * CRM API Client
 *
 * All functions require authentication token.
 */
import type {
  CRMProvider,
  CRMConnection,
  CRMConnectionListResponse,
  CRMProvidersResponse,
  CRMOAuthURLResponse,
  CRMSyncProgress,
} from '@/types'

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
  const { token } = options

  const response = await fetch(`${API_URL}/api/crm/providers`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch providers')
  }

  return response.json()
}

/**
 * List all CRM connections for the organization.
 */
export async function getConnections(
  options: FetchOptions
): Promise<CRMConnectionListResponse> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/crm/connections`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch connections')
  }

  return response.json()
}

/**
 * Get a specific CRM connection.
 */
export async function getConnection(
  provider: CRMProvider,
  options: FetchOptions
): Promise<CRMConnection> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/crm/connections/${provider}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    throw new Error('Connection not found')
  }

  return response.json()
}

/**
 * Get OAuth authorization URL for a provider.
 */
export async function getOAuthURL(
  provider: CRMProvider,
  options: FetchOptions
): Promise<CRMOAuthURLResponse> {
  const { token } = options

  const response = await fetch(
    `${API_URL}/api/crm/connections/${provider}/oauth/url`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  )

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.detail || 'Failed to get OAuth URL')
  }

  return response.json()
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
  const { token } = options

  const response = await fetch(
    `${API_URL}/api/crm/connections/${provider}/oauth/callback`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code, state }),
    }
  )

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.detail || 'OAuth callback failed')
  }

  return response.json()
}

/**
 * Connect with API key (for Follow Up Boss).
 */
export async function connectWithAPIKey(
  provider: CRMProvider,
  apiKey: string,
  options: FetchOptions
): Promise<CRMConnection> {
  const { token } = options

  const response = await fetch(
    `${API_URL}/api/crm/connections/${provider}/connect`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ api_key: apiKey }),
    }
  )

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.detail || 'Connection failed')
  }

  return response.json()
}

/**
 * Disconnect a CRM integration.
 */
export async function disconnectCRM(
  provider: CRMProvider,
  options: FetchOptions
): Promise<void> {
  const { token } = options

  const response = await fetch(`${API_URL}/api/crm/connections/${provider}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.detail || 'Disconnect failed')
  }
}

/**
 * Sync leads from a CRM provider.
 * Returns an EventSource for SSE progress events.
 */
export function syncLeads(
  provider: CRMProvider,
  options: FetchOptions & { limit?: number; onProgress: (event: CRMSyncProgress) => void; onError: (error: string) => void; onComplete: () => void }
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
  const { token } = options

  const response = await fetch(
    `${API_URL}/api/crm/connections/${provider}/sync/status`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  )

  if (!response.ok) {
    throw new Error('Failed to get sync status')
  }

  return response.json()
}
