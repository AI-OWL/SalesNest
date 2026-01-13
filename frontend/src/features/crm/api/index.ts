/**
 * CRM API Service
 *
 * Handles all CRM-related API calls.
 */
import type {
  CRMProvider,
  CRMProvidersResponse,
  CRMConnectionListResponse,
  CRMOAuthURLResponse,
  CRMConnection,
  CRMSyncProgress,
} from '@/types'

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const CRM_API_BASE = `${API_BASE_URL}/api/crm`

interface RequestOptions {
  token: string
}

interface SyncOptions extends RequestOptions {
  limit?: number
  onProgress?: (progress: CRMSyncProgress) => void
  onError?: (error: string) => void
  onComplete?: () => void
}

/**
 * Get list of available CRM providers
 */
export async function getProviders(options: RequestOptions): Promise<CRMProvidersResponse> {
  const response = await fetch(`${CRM_API_BASE}/providers`, {
    headers: {
      'Authorization': `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch providers')
  }

  return response.json()
}

/**
 * Get list of existing CRM connections
 */
export async function getConnections(options: RequestOptions): Promise<CRMConnectionListResponse> {
  const response = await fetch(`${CRM_API_BASE}/connections`, {
    headers: {
      'Authorization': `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('Failed to fetch connections')
  }

  return response.json()
}

/**
 * Get OAuth URL for CRM provider
 */
export async function getOAuthURL(
  provider: CRMProvider,
  options: RequestOptions
): Promise<CRMOAuthURLResponse> {
  const response = await fetch(`${CRM_API_BASE}/connections/${provider}/oauth/url`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.detail || 'Failed to get OAuth URL')
  }

  return response.json()
}

/**
 * Complete OAuth callback
 */
export async function completeOAuthCallback(
  provider: CRMProvider,
  code: string,
  state: string,
  options: RequestOptions
): Promise<CRMConnection> {
  const response = await fetch(`${CRM_API_BASE}/connections/${provider}/oauth/callback`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ code, state }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.detail || 'OAuth callback failed')
  }

  return response.json()
}

/**
 * Connect with API key
 */
export async function connectWithAPIKey(
  provider: CRMProvider,
  apiKey: string,
  options: RequestOptions
): Promise<CRMConnection> {
  const response = await fetch(`${CRM_API_BASE}/connections/${provider}/connect`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ api_key: apiKey }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.detail || 'Failed to connect')
  }

  return response.json()
}

/**
 * Disconnect CRM
 */
export async function disconnectCRM(
  provider: CRMProvider,
  options: RequestOptions
): Promise<void> {
  const response = await fetch(`${CRM_API_BASE}/connections/${provider}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.detail || 'Failed to disconnect')
  }
}

/**
 * Sync leads from CRM with Server-Sent Events for progress
 */
export function syncLeads(
  provider: CRMProvider,
  options: SyncOptions
): () => void {
  const url = new URL(`${CRM_API_BASE}/connections/${provider}/sync`)
  if (options.limit) {
    url.searchParams.append('limit', options.limit.toString())
  }

  // For SSE with auth, we need to pass token as header
  // Since EventSource doesn't support custom headers, we'll use fetch with streaming
  const controller = new AbortController()
  
  fetch(url.toString(), {
    headers: {
      'Authorization': `Bearer ${options.token}`,
      'Accept': 'text/event-stream',
    },
    signal: controller.signal,
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error('Sync request failed')
      }

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()

      if (!reader) {
        throw new Error('No response body')
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value)
        const lines = chunk.split('\n')

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6)
            try {
              const progress: CRMSyncProgress = JSON.parse(data)
              
              if (progress.type === 'error') {
                options.onError?.(progress.message || 'Sync failed')
                break
              } else if (progress.type === 'complete') {
                options.onProgress?.(progress)
                options.onComplete?.()
                break
              } else {
                options.onProgress?.(progress)
              }
            } catch (error) {
              console.error('Failed to parse sync progress:', error)
            }
          }
        }
      }
    })
    .catch((error) => {
      if (error.name !== 'AbortError') {
        options.onError?.('Connection error during sync')
      }
    })

  // Return cancel function
  return () => {
    controller.abort()
  }
}