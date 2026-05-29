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

/** CRM integration request (modal form payload) */
export interface CRMIntegrationRequestPayload {
  name: string
  website?: string
  useCase?: string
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
 * Submit a request for a new CRM integration (emails the SalesNest team).
 */
export async function submitIntegrationRequest(
  body: CRMIntegrationRequestPayload,
  options: RequestOptions
): Promise<void> {
  const response = await fetch(`${CRM_API_BASE}/integration-requests`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: body.name,
      website: body.website || undefined,
      useCase: body.useCase || undefined,
    }),
  })

  if (!response.ok) {
    let detail = 'Failed to submit request'
    try {
      const errBody = await response.json()
      if (typeof errBody.detail === 'string') {
        detail = errBody.detail
      } else if (Array.isArray(errBody.detail)) {
        detail = errBody.detail.map((x: { msg?: string }) => x.msg).filter(Boolean).join(', ') || detail
      }
    } catch {
      /* ignore */
    }
    throw new Error(detail)
  }
}

/**
 * Get OAuth URL for CRM provider
 *  FIXED: Using correct endpoint /connections/{provider}/oauth/url
 */
export async function getOAuthURL(
  provider: CRMProvider,
  options: { token: string; redirectUri?: string }
): Promise<{ url: string; state: string }> {
  // FIXED: Use /connections/ instead of /providers/
  const url = new URL(`${CRM_API_BASE}/connections/${provider}/oauth/url`)
  
  // Add redirect_uri as query parameter if provided
  if (options.redirectUri) {
    url.searchParams.append('redirect_uri', options.redirectUri)
    console.log(' [CRM API] Adding redirect_uri:', options.redirectUri)
  }

  console.log(' [CRM API] Requesting OAuth URL:', url.toString())

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })

  if (!response.ok) {
    const error = await response.text()
    console.error('[CRM API] OAuth URL request failed:', error)
    throw new Error(`Failed to get OAuth URL: ${error}`)
  }

  const data = await response.json()
  
  console.log(' [CRM API] OAuth URL received:', {
    url: data.authorization_url || data.url,
    state: data.state
  })

  return {
    url: data.authorization_url || data.url,
    state: data.state,
  }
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

export interface CRMPreviewDealSample {
  name: string
  stage?: string | null
  outcome?: string | null
  amount?: number | null
  lost_reason?: string | null
}

export interface CRMPreviewResponse {
  provider: string
  deals_sample: CRMPreviewDealSample[]
  deals_total_estimate: number
  lost_deals_count: number
  won_deals_count: number
  open_deals_count: number
  objection_previews: string[]
  supports_deal_sync: boolean
}

export type CrmEnrichmentStatusApi = {
  status: 'not_started' | 'pending' | 'complete' | 'failed'
  timeline_days: number
  deals_analyzed: number
  objections_found: number
  win_rate: number
  updated_at: string
  error: string | null
}

export async function getConnectionPreview(
  provider: CRMProvider,
  options: RequestOptions,
): Promise<CRMPreviewResponse> {
  const response = await fetch(`${CRM_API_BASE}/connections/${provider}/preview`, {
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.detail || 'Failed to load CRM preview')
  }
  return response.json()
}

export async function updateConnectionSettings(
  provider: CRMProvider,
  settings: {
    auto_sync_enabled?: boolean
    sync_frequency?: string
    sync_timeline_days?: number
  },
  options: RequestOptions,
): Promise<CRMConnection> {
  const response = await fetch(`${CRM_API_BASE}/connections/${provider}/settings`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(settings),
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.detail || 'Failed to update settings')
  }
  return response.json()
}

export async function getCrmEnrichmentStatus(options: RequestOptions): Promise<CrmEnrichmentStatusApi> {
  const response = await fetch(`${CRM_API_BASE}/enrichment/status`, {
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) {
    throw new Error('Failed to fetch enrichment status')
  }
  return response.json()
}

export async function startCrmEnrichment(
  timelineDays: 30 | 60 | 90 | 180,
  options: RequestOptions,
): Promise<void> {
  const response = await fetch(`${CRM_API_BASE}/enrichment/start`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ timeline_days: timelineDays }),
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err.detail || 'Failed to start CRM enrichment')
  }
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
 * Sync deals and objections from CRM with Server-Sent Events for progress
 */
export function syncDeals(
  provider: CRMProvider,
  options: SyncOptions & { timelineDays?: number }
): () => void {
  const url = new URL(`${CRM_API_BASE}/connections/${provider}/sync`)
  if (options.timelineDays) {
    url.searchParams.append('timeline_days', String(options.timelineDays))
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