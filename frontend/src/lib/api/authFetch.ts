/**
 * Auth-Aware Fetch Wrapper
 *
 * Centralized fetch utility that handles:
 * - Automatic token injection
 * - Token refresh queue (prevents race conditions)
 * - Token expiry checks
 * - Consistent error handling
 */

import { createLogger, withError } from '@/lib/logging'
import { useAuthStore } from '@/store/authStore'
import { isLocalMode } from '@/lib/auth/authMode'
import { readActiveUnitId } from '@/lib/auth/roles'
import { rewriteLibraryCoursesApiPath } from '@/lib/api/rewriteLibraryCoursesApiPath'
import { traceparent } from '@/lib/api/trace'

const log = createLogger('api.authFetch')

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
/** Avoid indefinite skeletons when the Python API is down or slow (cold start, dev reload). */
const DEFAULT_BROWSER_TIMEOUT_MS = 45_000

const TRANSIENT_STATUSES = new Set([502, 503, 504])
const TRANSIENT_RETRY_DELAYS_MS = [500, 1500]

// Token refresh state - prevents multiple concurrent refresh attempts
let refreshPromise: Promise<string | null> | null = null
let lastTokenFetch = 0
const TOKEN_CACHE_MS = 2000 // Cache token for 2 seconds to reduce stale-token window

function onAuthRoute(): boolean {
  if (typeof window === 'undefined') return false
  return window.location.pathname.startsWith('/auth')
}

/**
 * Validate that a token looks like a valid JWT
 */
function isValidJWT(token: string | null | undefined): token is string {
  if (!token || typeof token !== 'string') return false
  if (isLocalMode && token === 'dev-token') return true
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
      const live = useAuthStore.getState()

      // Wait for auth to finish initializing — with a 5s timeout so we never
      // hang forever after an OAuth redirect that reinitializes the store.
      // If a session token is already present, skip the wait so post-login
      // API fan-out is not serialized behind initialize().
      if (live.loading || !live.initialized) {
        if (isValidJWT(live.session?.access_token)) {
          lastTokenFetch = Date.now()
          return live.session.access_token
        }
        await Promise.race([
          useAuthStore.getState().awaitInitialized(),
          new Promise<void>((resolve) => setTimeout(resolve, 5000)),
        ])
      }

      const token = await useAuthStore.getState().getToken()

      if (!token) {
        log.warn('no_token_from_store', {
          hasSession: !!useAuthStore.getState().session,
          hasUser: !!useAuthStore.getState().user,
          initialized: useAuthStore.getState().initialized,
          loading: useAuthStore.getState().loading,
        })
      } else if (typeof token === 'string') {
        const parts = token.split('.')
        const badShape = parts.length !== 3 || parts.some((p) => p.length === 0)
        if (badShape) {
          log.warn('invalid_jwt_shape', { tokenPreview: `${token.slice(0, 20)}...` })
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

  const resolvedTimeoutMs =
    timeoutMs ?? (typeof window !== 'undefined' ? DEFAULT_BROWSER_TIMEOUT_MS : undefined)

  const resolveRequestUrl = (path: string): string => {
    if (path.startsWith('http')) return path
    /**
     * Browser: `/api/notifications/*` is implemented by Next.js and proxied to the Python API
     * (see `app/api/notifications/*`) so the inbox uses the real DB-backed feed from the backend.
     */
    if (typeof window !== 'undefined' && path.startsWith('/api/notifications')) {
      // Bell poll — hit Python API directly (avoids Next proxy 504 when API is busy).
      if (path === '/api/notifications/unread-count' || path.startsWith('/api/notifications/unread-count?')) {
        return `${API_URL}${path}`
      }
      return `${window.location.origin}${path}`
    }
    /**
     * Library course aliases → Hatch on the Python API.
     * Do not keep these same-origin: prod ALB sends `/api/*` to FastAPI, where the
     * Next `/api/library/courses` proxy routes are never reached.
     */
    if (path.startsWith('/api/library/courses')) {
      const method = String(fetchOptions.method || 'GET').toUpperCase()
      if (typeof window !== 'undefined' && method === 'DELETE') {
        const qIdx = path.indexOf('?')
        const pathname = qIdx >= 0 ? path.slice(0, qIdx) : path
        const query = qIdx >= 0 ? path.slice(qIdx) : ''
        return `${window.location.origin}${pathname}${query}`
      }
      return `${API_URL}${rewriteLibraryCoursesApiPath(path, method)}`
    }
    /** Hatch learn + voice (progress, modules, LiveKit) — proxied for consistent auth in the browser. */
    if (
      typeof window !== 'undefined' &&
      (path.startsWith('/api/hatch/learn') || path.startsWith('/api/voice/'))
    ) {
      return `${window.location.origin}${path}`
    }
    /** Public invite validation — same-origin proxy avoids cross-origin latency on cold invite links. */
    if (typeof window !== 'undefined' && path.startsWith('/api/invitations/validate/')) {
      return `${window.location.origin}${path}`
    }
    return `${API_URL}${path}`
  }

  const url = resolveRequestUrl(endpoint)

  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const outerSignal = fetchOptions.signal ?? undefined
  let fetchSignal: AbortSignal | undefined = outerSignal
  const timeoutController =
    typeof resolvedTimeoutMs === 'number' && resolvedTimeoutMs > 0 ? new AbortController() : null
  if (timeoutController && resolvedTimeoutMs) {
    timeoutId = setTimeout(() => timeoutController.abort(), resolvedTimeoutMs)
    if (outerSignal) {
      fetchSignal =
        typeof AbortSignal !== 'undefined' && 'any' in AbortSignal
          ? (AbortSignal as typeof AbortSignal & { any: (signals: AbortSignal[]) => AbortSignal }).any([
              outerSignal,
              timeoutController.signal,
            ])
          : timeoutController.signal
      outerSignal.addEventListener(
        'abort',
        () => {
          if (timeoutId !== undefined) clearTimeout(timeoutId)
          timeoutController.abort()
        },
        { once: true },
      )
    } else {
      fetchSignal = timeoutController.signal
    }
  }

  // Get auth token if needed
  if (!skipAuth) {
    const token = await getAuthToken()

    if (!token) {
      const authState = useAuthStore.getState()
      log.error('request_blocked_no_token', {
        endpoint,
        hasSession: !!authState.session,
        hasUser: !!authState.user,
        initialized: authState.initialized,
        loading: authState.loading,
      })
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
        log.debug('using_refreshed_token')
      } else {
        log.error('token_expired_refresh_failed')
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

  // Only our own API: third-party hosts may reject the extra CORS header.
  if (!endpoint.startsWith('http') || endpoint.startsWith(API_URL)) {
    headers['traceparent'] = traceparent(headers['traceparent'])
  }

  const activeUnit = readActiveUnitId()
  if (activeUnit) {
    headers['X-SalesNest-Unit-Id'] = activeUnit
  }

  // Set default content type for JSON (omit for FormData so browser sets multipart boundary)
  if (!headers['Content-Type'] && fetchOptions.body && !(fetchOptions.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  try {
    const method = String(fetchOptions.method || 'GET').toUpperCase()
    const retryable = method === 'GET' || method === 'HEAD'
    let response = await fetch(url, {
      ...fetchOptions,
      ...(fetchSignal ? { signal: fetchSignal } : {}),
      headers,
    })
    // LB returns 502/503/504 while an instance is rolling or recovering; reads are safe to repeat.
    for (const delayMs of TRANSIENT_RETRY_DELAYS_MS) {
      if (!retryable || !TRANSIENT_STATUSES.has(response.status) || fetchSignal?.aborted) break
      log.warn('transient_status_retry', { endpoint, status: response.status, delayMs })
      await new Promise((resolve) => setTimeout(resolve, delayMs))
      if (fetchSignal?.aborted) break
      response = await fetch(url, {
        ...fetchOptions,
        ...(fetchSignal ? { signal: fetchSignal } : {}),
        headers,
      })
    }

    // Handle 401 — refresh token and retry once (skip in local dev: dev-token never refreshes)
    if (response.status === 401 && !skipAuth) {
      if (isLocalMode) {
        return { data: null, error: 'Not authenticated', status: 401 }
      }
      log.info('http_401_attempt_refresh', { endpoint })
      lastTokenFetch = 0 // Invalidate cache
      const freshToken = await useAuthStore.getState().forceRefreshToken()
      if (freshToken) {
        log.info('retry_after_refresh', { endpoint })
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
          log.error('retry_still_401_sign_out', { endpoint })
          if (!onAuthRoute()) {
            await useAuthStore.getState().signOut()
          }
          return { data: null, error: 'Session expired', status: 401 }
        }
      } else {
        log.error('refresh_failed_sign_out', { endpoint })
        if (!onAuthRoute()) {
          await useAuthStore.getState().signOut()
        }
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
        } else if (detail && typeof detail === 'object' && typeof detail.message === 'string') {
          errorMessage = detail.message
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
    const isNetwork =
      name === 'TypeError' &&
      /failed to fetch|network|load failed|suspended/i.test(msg)
    if (!isAbort && !isNetwork) {
      log.error('fetch_exception', { endpoint, ...withError(error) })
    } else if (isNetwork) {
      log.warn('fetch_network', { endpoint, ...withError(error) })
    }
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
        'traceparent': traceparent(),
      },
      body: body ? JSON.stringify(body) : undefined,
    })

    // Handle 401 — refresh token and retry once
    if (response.status === 401) {
      if (isLocalMode) {
        onError?.('Not authenticated')
        return () => {}
      }
      log.info('sse_401_attempt_refresh', { endpoint })
      lastTokenFetch = 0
      const freshToken = await useAuthStore.getState().forceRefreshToken()
      if (freshToken) {
        const retryResponse = await fetch(url, {
          method,
          headers: {
            'Authorization': `Bearer ${freshToken}`,
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
            'traceparent': traceparent(),
          },
          body: body ? JSON.stringify(body) : undefined,
        })
        if (retryResponse.ok) {
          response = retryResponse
        } else if (retryResponse.status === 401) {
          if (!onAuthRoute()) {
            await useAuthStore.getState().signOut()
          }
          onError?.('Session expired')
          return () => {}
        } else {
          onError?.(`Request failed: ${retryResponse.status}`)
          return () => {}
        }
      } else {
        if (!onAuthRoute()) {
          await useAuthStore.getState().signOut()
        }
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