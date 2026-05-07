import { NextResponse, type NextRequest } from 'next/server'
import { libraryGetTracks } from '@/lib/library/libraryMockStore'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return p.id
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  void req
  const id = await getId(ctx)
  const tracks = libraryGetTracks()
  const t = tracks.find((x) => x.id === id)
  if (!t) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(
    { error: 'Track updates are not yet supported by backend persistence' },
    { status: 501 },
  )
}
