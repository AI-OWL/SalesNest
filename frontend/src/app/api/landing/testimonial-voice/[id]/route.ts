import { type NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } },
) {
  const id = encodeURIComponent(params.id || '')
  const base = (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:8000'
  ).replace(/\/$/, '')

  const upstream = await fetch(`${base}/api/public/landing/testimonial-voice/${id}`, {
    method: 'GET',
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(45_000),
  })

  if (!upstream.ok) {
    const detail = await upstream.text()
    return NextResponse.json(
      { detail: detail || `TTS upstream ${upstream.status}` },
      { status: upstream.status },
    )
  }

  const headers = new Headers()
  headers.set('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg')
  headers.set('Cache-Control', upstream.headers.get('cache-control') || 'public, max-age=86400')
  const cacheHit = upstream.headers.get('x-tts-cache')
  if (cacheHit) headers.set('X-TTS-Cache', cacheHit)

  if (upstream.body) {
    return new NextResponse(upstream.body, { status: 200, headers })
  }
  const buf = await upstream.arrayBuffer()
  return new NextResponse(buf, { status: 200, headers })
}
