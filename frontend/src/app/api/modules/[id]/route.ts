import { NextResponse, type NextRequest } from 'next/server'
import {
  libraryDeleteModule,
  libraryGetModules,
  librarySetModule,
} from '@/lib/library/libraryMockStore'
import type { ModuleStatus, TrainingModule } from '@/types/module'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return p.id
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  const m = libraryGetModules().find((x) => x.id === id)
  if (!m) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(m)
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  try {
    const patch = (await req.json()) as Partial<TrainingModule>
    const allowed: Partial<TrainingModule> = {}
    if (patch.status) allowed.status = patch.status as ModuleStatus
    if (patch.title != null) allowed.title = String(patch.title)
    if (patch.description != null) allowed.description = String(patch.description)
    if (patch.category) allowed.category = patch.category
    const next = librarySetModule(id, allowed)
    if (!next) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json(next)
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  const ok = libraryDeleteModule(id)
  if (!ok) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ success: true })
}
