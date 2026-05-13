import { NextResponse, type NextRequest } from 'next/server'
import { cookies, headers } from 'next/headers'
import { libraryAssignModule } from '@/lib/library/libraryMockStore'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return p.id
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  try {
    const body = (await req.json()) as { rep_ids?: string[]; module_title?: string }
    const repIds = Array.isArray(body.rep_ids) ? body.rep_ids : []

    // Proxy to FastAPI for real notification delivery
    const h = await headers()
    const authorization = h.get('authorization') ?? req.headers.get('authorization') ?? ''
    const cookieHeader = (await cookies()).toString()
    try {
      const backendRes = await fetch(`${API_URL}/api/modules/${encodeURIComponent(id)}/assign`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(authorization ? { Authorization: authorization } : {}),
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
        body: JSON.stringify({
          rep_ids: repIds,
          module_title: body.module_title ?? '',
          module_id: id,
        }),
      })
      if (!backendRes.ok) {
        // fall through to mock store on backend failure so UI still works
        console.warn('[assign] backend returned', backendRes.status)
      }
    } catch (e) {
      console.warn('[assign] backend unreachable, falling back to mock:', e)
    }

    // Still update the mock store so the UI gets back an updated TrainingModule shape
    const next = libraryAssignModule(id, repIds)
    if (!next) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json(next)
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
}
