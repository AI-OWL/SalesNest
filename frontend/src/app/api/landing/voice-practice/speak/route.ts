import { type NextRequest, NextResponse } from 'next/server'
import { practiceSessionHeader } from '../_proxy'

export const dynamic = 'force-dynamic'

function apiBase() {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:8000'
  ).replace(/\/$/, '')
}

export async function POST(req: NextRequest) {
  const body = await req.text()
  const upstream = await fetch(`${apiBase()}/api/landing/voice-practice/speak`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...practiceSessionHeader(req) },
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
  const headers = new Headers()
  headers.set('Content-Type', upstream.headers.get('content-type') || 'audio/mpeg')
  if (upstream.body) {
    return new NextResponse(upstream.body, { status: 200, headers })
  }
  return new NextResponse(await upstream.arrayBuffer(), { status: 200, headers })
}
