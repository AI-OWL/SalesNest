import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ id: string }> } | { params: { id: string } }

async function getId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return encodeURIComponent(p.id)
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/courses/${id}`)
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/courses/${id}`, { method: 'PATCH' })
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  const id = await getId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/courses/${id}`, { method: 'DELETE' })
}
