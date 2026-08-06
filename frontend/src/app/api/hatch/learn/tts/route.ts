import { type NextRequest, NextResponse } from 'next/server'

/**
 * Binary-safe proxy for learn coach TTS (mp3).
 * Streams the upstream body through — do not buffer as text (corrupts audio).
 */
export async function POST(req: NextRequest) {
  const t0 = Date.now()
  const auth = req.headers.get('authorization')
  if (!auth) {
    console.log('[coach-tts]', 'proxy.401_no_auth')
    return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
  }

  const base = (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:8000'
  ).replace(/\/$/, '')

  const body = await req.text()
  let textLen = 0
  try {
    const parsed = JSON.parse(body) as { text?: string }
    textLen = typeof parsed?.text === 'string' ? parsed.text.length : 0
  } catch {
    /* ignore */
  }
  console.log('[coach-tts]', 'proxy.upstream_start', { textLen, base })

  const upstream = await fetch(`${base}/api/hatch/learn/tts`, {
    method: 'POST',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/json',
    },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(45_000),
  })

  const upstreamMs = Date.now() - t0
  if (!upstream.ok) {
    const detail = await upstream.text()
    console.log('[coach-tts]', 'proxy.upstream_error', {
      ms: upstreamMs,
      status: upstream.status,
      detail: detail.slice(0, 200),
    })
    return NextResponse.json(
      { detail: detail || `TTS upstream ${upstream.status}` },
      { status: upstream.status },
    )
  }
  console.log('[coach-tts]', 'proxy.upstream_ok', {
    ms: upstreamMs,
    cache: upstream.headers.get('x-tts-cache'),
    contentType: upstream.headers.get('content-type'),
  })

  // Stream bytes through when possible (avoids an extra full-buffer copy).
  const headers = new Headers()
  headers.set('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg')
  const cacheControl = upstream.headers.get('cache-control')
  if (cacheControl) headers.set('Cache-Control', cacheControl)
  else headers.set('Cache-Control', 'private, max-age=3600')
  const cacheHit = upstream.headers.get('x-tts-cache')
  if (cacheHit) headers.set('X-TTS-Cache', cacheHit)

  if (upstream.body) {
    return new NextResponse(upstream.body, { status: 200, headers })
  }

  const buf = await upstream.arrayBuffer()
  return new NextResponse(buf, { status: 200, headers })
}
