import { type NextRequest, NextResponse } from 'next/server'

function apiBase() {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:8000'
  ).replace(/\/$/, '')
}

export function practiceSessionHeader(req: NextRequest): Record<string, string> {
  const token = req.headers.get('x-practice-session')
  return token ? { 'X-Practice-Session': token } : {}
}

export async function proxyPracticeJson(req: NextRequest, path: string) {
  try {
    const upstream = await fetch(`${apiBase()}${path}${req.nextUrl.search}`, {
      method: req.method,
      headers: {
        'Content-Type': 'application/json',
        ...practiceSessionHeader(req),
      },
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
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
      { error: 'Practice catalog is unavailable right now.' },
      { status: 504 },
    )
  }
}
