import { NextResponse } from 'next/server'
import { tickJob } from '@/lib/library/moduleJobsMemory'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  const r = tickJob(id)
  if (!r) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(r)
}
