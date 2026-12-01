import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ moduleId: string }> } | { params: { moduleId: string } }

async function getParams(ctx: Ctx) {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return {
    moduleId: encodeURIComponent(p.moduleId),
  }
}

/** Proxies Hatch `POST` module practice complete. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const { moduleId } = await getParams(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/learn/modules/${moduleId}/module-practice/complete`)
}

