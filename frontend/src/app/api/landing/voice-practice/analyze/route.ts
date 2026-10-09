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
  try {
    const upstream = await fetch(`${apiBase()}/api/landing/voice-practice/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...practiceSessionHeader(req),
      },
      body: await req.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(45_000),
    })
    const text = await upstream.text()
    return new NextResponse(text, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
      },
    })
  } catch {
    return NextResponse.json(
      { detail: 'Call analysis is taking too long. Try again.' },
      { status: 504 },
    )
  }
}
