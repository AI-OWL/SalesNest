import { type NextRequest, NextResponse } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ moduleId: string }> } | { params: { moduleId: string } }

async function getModuleId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return encodeURIComponent(p.moduleId)
}

/**
 * Document navigations to this API path (e.g. mistaken link) should not 404 , 
 * send the learner back into the module player.
 */
export async function GET(req: NextRequest, ctx: Ctx) {
  const moduleId = await getModuleId(ctx)
  return NextResponse.redirect(new URL(`/hatch/learn/modules/${moduleId}`, req.url))
}

/** Proxies Hatch `POST /api/hatch/learn/modules/:id/complete`. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const moduleId = await getModuleId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/learn/modules/${moduleId}/complete`)
}
