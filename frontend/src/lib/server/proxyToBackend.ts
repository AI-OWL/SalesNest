import { NextRequest, NextResponse } from 'next/server'
import { traceIdOf, traceparent } from '@/lib/api/trace'

function backendBase(): string {
  return (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').replace(
    /\/$/,
    '',
  )
}

function _proxyUpstreamFailure(err: unknown): NextResponse {
  const name = err instanceof Error ? err.name : ''
  const timedOut = name === 'TimeoutError' || name === 'AbortError'
  return NextResponse.json(
    { detail: timedOut ? 'Upstream request timed out' : 'Upstream request failed' },
    { status: timedOut ? 504 : 502 },
  )
}

/**
 * Forward an authenticated request to the Python API (Bearer from the incoming request).
 * Server should use `API_URL` (Docker internal) when set; falls back to `NEXT_PUBLIC_API_URL`.
 */
export async function proxyBackendAuthRequest(
  req: NextRequest,
  path: string,
  init?: { method?: string; body?: BodyInit | null; timeoutMs?: number },
): Promise<NextResponse> {
  const auth = req.headers.get('authorization')
  if (!auth) {
    return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
  }

  const method = (init?.method ?? req.method).toUpperCase()
  const base = backendBase()
  const u = new URL(req.url)
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  // Query string must come only from the incoming Next request — never duplicate `?` on `path`.
  const pathBase = normalizedPath.split('?')[0]?.split('#')[0] ?? normalizedPath
  const target = `${base}${pathBase}${u.search}`

  const tp = traceparent(req.headers.get('traceparent'))
  const headers: Record<string, string> = { Authorization: auth, traceparent: tp }

  let body: BodyInit | undefined
  if (!['GET', 'HEAD', 'DELETE'].includes(method)) {
    const contentType = req.headers.get('content-type')
    if (contentType) headers['Content-Type'] = contentType
    body = init?.body !== undefined ? (init.body ?? undefined) : await req.text()
  }

  const upstreamTimeoutMs =
    typeof init?.timeoutMs === 'number' && init.timeoutMs > 0
      ? init.timeoutMs
      : method === 'DELETE'
        ? 120_000
        : 60_000

  try {
    const r = await fetch(target, {
      method,
      headers,
      ...(body !== undefined ? { body } : {}),
      cache: 'no-store',
      signal: AbortSignal.timeout(upstreamTimeoutMs),
    })

    const text = await r.text()
    const ct = r.headers.get('content-type') || 'application/json'
    return new NextResponse(text, { status: r.status, headers: { 'content-type': ct, 'x-trace-id': traceIdOf(tp) } })
  } catch (err) {
    return _proxyUpstreamFailure(err)
  }
}

/** @deprecated Use {@link proxyBackendAuthRequest} — kept for notification route imports. */
export const proxyNotificationRequest = proxyBackendAuthRequest

/** Forward a public (no auth) GET to the Python API — e.g. invite token validation. */
export async function proxyBackendPublicRequest(
  req: NextRequest,
  path: string,
): Promise<NextResponse> {
  const method = req.method.toUpperCase()
  const base = backendBase()
  const u = new URL(req.url)
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const pathBase = normalizedPath.split('?')[0]?.split('#')[0] ?? normalizedPath
  const target = `${base}${pathBase}${u.search}`

  const tp = traceparent(req.headers.get('traceparent'))
  try {
    const r = await fetch(target, {
      method,
      headers: { traceparent: tp },
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })

    const text = await r.text()
    const ct = r.headers.get('content-type') || 'application/json'
    return new NextResponse(text, { status: r.status, headers: { 'content-type': ct, 'x-trace-id': traceIdOf(tp) } })
  } catch (err) {
    return _proxyUpstreamFailure(err)
  }
}
