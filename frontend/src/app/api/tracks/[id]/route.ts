import { NextResponse, type NextRequest } from 'next/server'
import { libraryGetTracks } from '@/lib/library/libraryMockStore'
import type { LearningTrack } from '@/types/module'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return p.id
}

/** Tracks are derived from modules in the mock store; PATCH is a no-op success for UI wiring. */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  const tracks = libraryGetTracks()
  const t = tracks.find((x) => x.id === id)
  if (!t) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  try {
    const patch = (await req.json()) as Partial<LearningTrack>
    const merged: LearningTrack = {
      ...t,
      ...patch,
      modules: patch.modules ?? t.modules,
    }
    return NextResponse.json(merged)
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
}
