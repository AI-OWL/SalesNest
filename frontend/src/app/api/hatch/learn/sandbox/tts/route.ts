import { type NextRequest, NextResponse } from 'next/server'

/**
 * Binary-safe proxy for sandbox TTS (mp3).
 * Do not use proxyBackendAuthRequest here — it reads the body as text and corrupts audio.
 */
export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization')
  if (!auth) {
    return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
  }

  const base = (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:8000'
  ).replace(/\/$/, '')

  const body = await req.text()
  const upstream = await fetch(`${base}/api/hatch/learn/sandbox/tts`, {
    method: 'POST',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/json',
    },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(60_000),
  })

  if (!upstream.ok) {
    const detail = await upstream.text()
    return NextResponse.json(
      { detail: detail || `TTS upstream ${upstream.status}` },
      { status: upstream.status },
    )
  }

  const buf = await upstream.arrayBuffer()
  return new NextResponse(buf, {
    status: 200,
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
      'Cache-Control': 'no-store',
    },
  })
}
