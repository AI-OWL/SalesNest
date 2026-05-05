import { NextResponse, type NextRequest } from 'next/server'
import { libraryDuplicateModule } from '@/lib/library/libraryMockStore'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return p.id
}

export async function POST(_req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  const copy = libraryDuplicateModule(id)
  if (!copy) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(copy, { status: 201 })
}
