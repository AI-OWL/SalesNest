/**
 * Auth-Aware Fetch Wrapper
 *
 * Centralized fetch utility that handles:
 * - Automatic token injection
 * - Token refresh queue (prevents race conditions)
 * - Token expiry checks
 * - Consistent error handling
 */

import { useAuthStore } from '@/store/authStore'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

// Token refresh state - prevents multiple concurrent refresh attempts
let refreshPromise: Promise<string | null> | null = null
let lastTokenFetch = 0
const TOKEN_CACHE_MS = 2000 // Cache token for 2 seconds to reduce stale-token window

/**
 * Validate that a token looks like a valid JWT
 */
function isValidJWT(token: string | null | undefined): token is string {
  if (!token || typeof token !== 'string') return false
  const parts = token.split('.')
  return parts.length === 3 && parts.every(part => part.length > 0)
}

/**
 * Get a valid auth token, with refresh queue to prevent race conditions.
 * Multiple simultaneous calls will share the same refresh promise.
 */
export async function getAuthToken(): Promise<string | null> {
  const now = Date.now()
  const store = useAuthStore.getState()

  // If we have a valid cached session and it's recent, use it
  if (isValidJWT(store.session?.access_token) && now - lastTokenFetch < TOKEN_CACHE_MS) {
    return store.session.access_token
  }

  // If a refresh is already in progress, wait for it
  if (refreshPromise) {
    return refreshPromise
  }

  // Start a new refresh
  refreshPromise = (async () => {
    try {
      // Wait for auth to finish initializing
      if (store.loading || !store.initialized) {
        await useAuthStore.getState().awaitInitialized()
      }
      
      const token = await store.getToken()

      // Debug logging in development
      if (process.env.NODE_ENV === 'development') {
        if (!token) {
          console.warn('[authFetch] No token available from auth store')
          console.log('[authFetch] Auth store state:', {
            hasSession: !!store.session,
            hasUser: !!store.user,
            initialized: store.initialized,
            loading: store.loading,
            sessionToken: store.session?.access_token?.substring(0, 20) + '...',
          })
        } else if (typeof token === 'string') {
          const tokenPreview = token.substring(0, 20) + '...'
          if (!isValidJWT(token)) {
            console.warn('[authFetch] Token is not a valid JWT:', tokenPreview)
          }
        }
      }

      // Validate the token before returning
      if (!isValidJWT(token)) {
        return null
      }

      lastTokenFetch = Date.now()
      return token
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

/**
 * Check if a JWT token is expired or about to expire
 */
export function isTokenExpired(token: string, bufferSeconds = 60): boolean {
  try {
    // JWT structure: header.payload.signature
    const parts = token.split('.')
    if (parts.length !== 3) return true

    const payload = JSON.parse(atob(parts[1]))
    const exp = payload.exp

    if (!exp) return false // No expiry claim

    const now = Math.floor(Date.now() / 1000)
    return exp - now < bufferSeconds
  } catch {
    return true // If we can't parse, assume expired
  }
}

export interface AuthFetchOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>
  skipAuth?: boolean // For public endpoints
  /** Abort the request after this many ms (avoids indefinite hangs on bad networks / proxies). */
  timeoutMs?: number
}

export interface AuthFetchResult<T> {
  data: T | null
  error: string | null
  status: number
}

/**
 * Auth-aware fetch wrapper that automatically injects tokens
 * and handles common error cases.
 */
export async function authFetch<T = unknown>(
  endpoint: string,
  options: AuthFetchOptions = {}
): Promise<AuthFetchResult<T>> {
  const { headers = {}, skipAuth = false, timeoutMs, ...fetchOptions } = options

  // Build URL
  const url = endpoint.startsWith('http') ? endpoint : `${API_URL}${endpoint}`

  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const outerSignal = fetchOptions.signal ?? undefined
  let fetchSignal: AbortSignal | undefined = outerSignal
  const timeoutController =
    typeof timeoutMs === 'number' && timeoutMs > 0 ? new AbortController() : null
  if (timeoutController && timeoutMs) {
    fetchSignal = timeoutController.signal
    timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs)
    if (outerSignal) {
      outerSignal.addEventListener(
        'abort',
        () => {
          if (timeoutId !== undefined) clearTimeout(timeoutId)
          timeoutController.abort()
        },
        { once: true }
      )
    }
  }

  // Get auth token if needed
  if (!skipAuth) {
    const token = await getAuthToken()

    if (!token) {
      // Debug: Log why token is missing
      if (process.env.NODE_ENV === 'development') {
        const authState = useAuthStore.getState()
        console.error('[authFetch] No token available for request to:', endpoint)
        console.error('[authFetch] Auth state:', {
          hasSession: !!authState.session,
          hasUser: !!authState.user,
          initialized: authState.initialized,
          loading: authState.loading,
          sessionToken: authState.session?.access_token?.substring(0, 30) + '...',
        })
      }
      return {
        data: null,
        error: 'Not authenticated',
        status: 401,
      }
    }

    // Check if token is about to expire
    if (isTokenExpired(token)) {
      // Force a session refresh
      const freshToken = await useAuthStore.getState().forceRefreshToken()
      if (freshToken && isValidJWT(freshToken)) {
        headers['Authorization'] = `Bearer ${freshToken}`
        if (process.env.NODE_ENV === 'development') {
          console.log('[authFetch] Using refreshed token')
        }
      } else {
        if (process.env.NODE_ENV === 'development') {
          console.error('[authFetch] Token expired and no fresh token available')
        }
        return {
          data: null,
          error: 'Session expired',
          status: 401,
        }
      }
    } else {
      headers['Authorization'] = `Bearer ${token}`
    }
  }

  // Set default content type for JSON (omit for FormData so browser sets multipart boundary)
  if (!headers['Content-Type'] && fetchOptions.body && !(fetchOptions.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      ...(fetchSignal ? { signal: fetchSignal } : {}),
      headers,
    })

    // Handle 401 — refresh token and retry once
    if (response.status === 401 && !skipAuth) {
      if (process.env.NODE_ENV === 'development') {
        console.log('[authFetch] Got 401, refreshing token...')
      }
      lastTokenFetch = 0 // Invalidate cache
      const freshToken = await useAuthStore.getState().forceRefreshToken()
      if (freshToken) {
        if (process.env.NODE_ENV === 'development') {
          console.log('[authFetch] Retrying with refreshed token')
        }
        const retryResponse = await fetch(url, {
          ...fetchOptions,
          headers: { ...headers, 'Authorization': `Bearer ${freshToken}` },
        })
        if (retryResponse.ok) {
          const contentType = retryResponse.headers.get('content-type')
          if (!contentType || !contentType.includes('application/json')) {
            return { data: null, error: null, status: retryResponse.status }
          }
          const data = await retryResponse.json()
          return { data: data as T, error: null, status: retryResponse.status }
        }
        // Retry also failed — fall through to sign out
        if (retryResponse.status === 401) {
          if (process.env.NODE_ENV === 'development') {
            console.error('[authFetch] Retry also got 401, signing out')
          }
          await useAuthStore.getState().signOut()
          return { data: null, error: 'Session expired', status: 401 }
        }
      } else {
        // Refresh failed entirely — sign out
        if (process.env.NODE_ENV === 'development') {
          console.error('[authFetch] Token refresh failed, signing out')
        }
        await useAuthStore.getState().signOut()
        return { data: null, error: 'Session expired', status: 401 }
      }
    }

    // Handle non-OK responses
    if (!response.ok) {
      let errorMessage = `Request failed with status ${response.status}`

      try {
        const errorData = await response.json()
        const detail = errorData.detail
        if (typeof detail === 'string') {
          errorMessage = detail
        } else if (Array.isArray(detail)) {
          errorMessage = detail.map((e: any) => e.msg || JSON.stringify(e)).join('; ')
        } else if (errorData.message) {
          errorMessage = errorData.message
        }
      } catch {
        // Response wasn't JSON, use status text
        errorMessage = response.statusText || errorMessage
      }

      return {
        data: null,
        error: errorMessage,
        status: response.status,
      }
    }

    // Handle empty responses
    const contentType = response.headers.get('content-type')
    if (!contentType || !contentType.includes('application/json')) {
      return {
        data: null,
        error: null,
        status: response.status,
      }
    }

    const data = await response.json()
    return {
      data: data as T,
      error: null,
      status: response.status,
    }
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    const msg = error instanceof Error ? error.message : 'Network error'
    const isAbort = name === 'AbortError' || msg.includes('aborted')
    return {
      data: null,
      error: isAbort ? 'Request timed out or was cancelled' : msg,
      status: 0,
    }
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId)
  }
}

/**
 * Convenience methods for common HTTP methods
 */
export const api = {
  get: <T = unknown>(endpoint: string, options?: AuthFetchOptions) =>
    authFetch<T>(endpoint, { ...options, method: 'GET' }),

  post: <T = unknown>(endpoint: string, body?: unknown, options?: AuthFetchOptions) =>
    authFetch<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    }),

  put: <T = unknown>(endpoint: string, body?: unknown, options?: AuthFetchOptions) =>
    authFetch<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    }),

  patch: <T = unknown>(endpoint: string, body?: unknown, options?: AuthFetchOptions) =>
    authFetch<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    }),

  delete: <T = unknown>(endpoint: string, options?: AuthFetchOptions) =>
    authFetch<T>(endpoint, { ...options, method: 'DELETE' }),
}

/**
 * SSE (Server-Sent Events) helper with auth
 * Used for streaming endpoints like research progress
 */
export async function authSSE(
  endpoint: string,
  options: {
    method?: 'GET' | 'POST'
    body?: unknown
    onMessage: (event: unknown) => void
    onError?: (error: string) => void
    onComplete?: () => void
  }
): Promise<() => void> {
  const { method = 'POST', body, onMessage, onError, onComplete } = options

  const token = await getAuthToken()
  if (!token) {
    onError?.('Not authenticated')
    return () => {}
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_URL}${endpoint}`

  try {
    let response = await fetch(url, {
      method,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
      },
      body: body ? JSON.stringify(body) : undefined,
    })

    // Handle 401 — refresh token and retry once
    if (response.status === 401) {
      if (process.env.NODE_ENV === 'development') {
        console.log('[authSSE] Got 401, refreshing token...')
      }
      lastTokenFetch = 0
      const freshToken = await useAuthStore.getState().forceRefreshToken()
      if (freshToken) {
        const retryResponse = await fetch(url, {
          method,
          headers: {
            'Authorization': `Bearer ${freshToken}`,
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
          },
          body: body ? JSON.stringify(body) : undefined,
        })
        if (retryResponse.ok) {
          // Use retryResponse instead — reassign and continue
          response = retryResponse
        } else if (retryResponse.status === 401) {
          await useAuthStore.getState().signOut()
          onError?.('Session expired')
          return () => {}
        } else {
          onError?.(`Request failed: ${retryResponse.status}`)
          return () => {}
        }
      } else {
        await useAuthStore.getState().signOut()
        onError?.('Session expired')
        return () => {}
      }
    } else if (!response.ok) {
      onError?.(`Request failed: ${response.status}`)
      return () => {}
    }

    const reader = response.body?.getReader()
    if (!reader) {
      onError?.('No response body')
      return () => {}
    }

    const decoder = new TextDecoder()
    let buffer = ''
    let cancelled = false

    // Process stream
    const processStream = async () => {
      try {
        while (!cancelled) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })

          // Process complete SSE messages
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6))
                onMessage(data)
              } catch {
                // Skip invalid JSON
              }
            }
          }
        }
        onComplete?.()
      } catch (error) {
        if (!cancelled) {
          onError?.(error instanceof Error ? error.message : 'Stream error')
        }
      } finally {
        reader.releaseLock()
      }
    }

    processStream()

    // Return cancel function
    return () => {
      cancelled = true
      reader.cancel()
    }
  } catch (error) {
    onError?.(error instanceof Error ? error.message : 'Network error')
    return () => {}
  }
}
