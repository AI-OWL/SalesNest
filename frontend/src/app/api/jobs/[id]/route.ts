import { NextResponse } from 'next/server'
import { tickJob } from '@/lib/library/moduleJobsMemory'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  console.log(`[jobs/[id]] GET id=${id}`)
  const r = await tickJob(id)
  if (!r) {
    console.warn(`[jobs/[id]] tickJob returned null for id=${id} → 404`)
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  console.log(`[jobs/[id]] responding status=${r.status}`)
  return NextResponse.json(r)
}