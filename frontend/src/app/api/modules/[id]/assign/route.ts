import { NextResponse, type NextRequest } from 'next/server'
import { libraryAssignModule } from '@/lib/library/libraryMockStore'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return p.id
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  try {
    const body = (await req.json()) as { rep_ids?: string[] }
    const repIds = Array.isArray(body.rep_ids) ? body.rep_ids : []
    const next = libraryAssignModule(id, repIds)
    if (!next) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json(next)
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
}
