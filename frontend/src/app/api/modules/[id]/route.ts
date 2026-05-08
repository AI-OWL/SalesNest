import { backendBase, proxyNotificationRequest } from '@/lib/server/proxyToBackend'
import { NextResponse, type NextRequest } from 'next/server'

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params
  return proxyNotificationRequest(req, `/api/hatch/admin/course/${id}/publish`, {
    method: 'POST',
  })
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params
  const auth = req.headers.get('authorization')
  if (!auth) {
    return NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
  }
  const base = backendBase()
  const headers: Record<string, string> = { Authorization: auth }
  const enc = encodeURIComponent(id)

  let r = await fetch(`${base}/api/hatch/courses/${enc}`, {
    method: 'GET',
    headers,
    cache: 'no-store',
  })
  if (r.status === 404) {
    r = await fetch(`${base}/api/hatch/courses/modules/by-id/${enc}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    })
  }

  const text = await r.text()
  const ct = r.headers.get('content-type') || 'application/json'
  return new NextResponse(text, { status: r.status, headers: { 'content-type': ct } })
}