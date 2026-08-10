import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return (p.id ?? '').trim()
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/courses/${id}`)
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/courses/${id}`, { method: 'PUT' })
}

/** Alias — Hatch course update is PUT; keep PATCH for older clients. */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/courses/${id}`, { method: 'PUT' })
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/courses/${id}`, { method: 'DELETE' })
}
