import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Same-origin course-video playback proxy.
 *
 * The API mints `/api/hatch/course-video/media/...?exp&sig` for <video>.
 * Locally Next would otherwise return HTML 404 → MEDIA_ELEMENT_ERROR: Format error.
 * We forward to FastAPI with redirect:manual so the browser follows the 302 to S3
 * (Range requests stay on S3, not streamed through Next).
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
    return NextResponse.json({ detail: 'Video not found' }, { status: 404 })
  }

  const target = `${backendBase()}/api/hatch/course-video/media/${key}${req.nextUrl.search}`
  let upstream: Response
  try {
    upstream = await fetch(target, {
      method: req.method,
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Upstream unreachable'
    return NextResponse.json({ detail: msg }, { status: 502 })
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    const location = upstream.headers.get('location')
    if (location) {
      return NextResponse.redirect(location, upstream.status as 302)
    }
  }

  const body = await upstream.arrayBuffer()
  const headers = new Headers()
  const ct = upstream.headers.get('content-type')
  if (ct) headers.set('content-type', ct)
  return new NextResponse(body, { status: upstream.status, headers })
}

type RouteCtx = { params: { path: string[] } }

export async function GET(req: NextRequest, ctx: RouteCtx) {
  return proxyMedia(req, ctx.params.path ?? [])
}

export async function HEAD(req: NextRequest, ctx: RouteCtx) {
  return proxyMedia(req, ctx.params.path ?? [])
}
