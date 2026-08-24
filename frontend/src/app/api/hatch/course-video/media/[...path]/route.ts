import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Same-origin course-video playback proxy (local/dev).
 *
 * Prod ALB routes `/api/*` to FastAPI directly. Locally Next would otherwise
 * return HTML 404 → MEDIA_ELEMENT_ERROR: Format error. We forward to FastAPI
 * and pass through the streamed MP4 (Range-aware).
 */

function backendBase(): string {
  return (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').replace(
    /\/$/,
    '',
  )
}

async function proxyMedia(
  req: NextRequest,
  pathSegments: string[],
): Promise<NextResponse> {
  const key = pathSegments.map((s) => encodeURIComponent(s)).join('/')
  if (!key) {
    return new NextResponse(null, { status: 404, headers: { 'content-type': 'video/mp4' } })
  }

  const target = `${backendBase()}/api/hatch/course-video/media/${key}${req.nextUrl.search}`
  const headers: HeadersInit = {}
  const range = req.headers.get('range')
  if (range) headers.Range = range

  console.log('[course-video-debug] media proxy request', {
    method: req.method,
    key: key.slice(0, 120),
    hasExp: req.nextUrl.searchParams.has('exp'),
    hasSig: req.nextUrl.searchParams.has('sig'),
    range: range ?? null,
    backendBase: backendBase(),
    target: target.slice(0, 220),
  })

  let upstream: Response
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(60_000),
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Upstream unreachable'
    console.error('[course-video-debug] media proxy upstream fetch failed', {
      target: target.slice(0, 220),
      msg,
    })
    return new NextResponse(null, { status: 502, headers: { 'content-type': 'video/mp4' } })
  }

  console.log('[course-video-debug] media proxy upstream response', {
    status: upstream.status,
    contentType: upstream.headers.get('content-type'),
    contentLength: upstream.headers.get('content-length'),
    contentRange: upstream.headers.get('content-range'),
    location: upstream.headers.get('location')?.slice(0, 160) ?? null,
  })

  if (upstream.status >= 300 && upstream.status < 400) {
    const location = upstream.headers.get('location')
    if (location) {
      console.warn('[course-video-debug] media proxy following redirect', {
        status: upstream.status,
        location: location.slice(0, 160),
      })
      return NextResponse.redirect(location, upstream.status as 302)
    }
  }

  const outHeaders = new Headers()
  for (const name of [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'etag',
    'cache-control',
  ]) {
    const v = upstream.headers.get(name)
    if (v) outHeaders.set(name, v)
  }
  if (!outHeaders.has('content-type')) {
    outHeaders.set('content-type', 'video/mp4')
  }

  if (upstream.status >= 400) {
    console.error('[course-video-debug] media proxy returning error status to <video>', {
      status: upstream.status,
      key: key.slice(0, 120),
    })
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  })
}

type RouteCtx = { params: { path: string[] } | Promise<{ path: string[] }> }

async function pathFromCtx(ctx: RouteCtx): Promise<string[]> {
  const raw = ctx.params
  const params = typeof (raw as Promise<{ path: string[] }>).then === 'function'
    ? await (raw as Promise<{ path: string[] }>)
    : (raw as { path: string[] })
  return params?.path ?? []
}

export async function GET(req: NextRequest, ctx: RouteCtx) {
  return proxyMedia(req, await pathFromCtx(ctx))
}

export async function HEAD(req: NextRequest, ctx: RouteCtx) {
  return proxyMedia(req, await pathFromCtx(ctx))
}
