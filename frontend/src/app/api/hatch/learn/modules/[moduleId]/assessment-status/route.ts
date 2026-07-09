import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ moduleId: string }> } | { params: { moduleId: string } }

async function getModuleId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return encodeURIComponent(p.moduleId)
}

/** Proxies Hatch `GET /api/hatch/learn/modules/:id/assessment-status` (prior module assessment result). */
export async function GET(req: NextRequest, ctx: Ctx) {
  const moduleId = await getModuleId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/learn/modules/${moduleId}/assessment-status`)
}
