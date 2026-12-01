import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ moduleId: string, blockId: string }> } | { params: { moduleId: string, blockId: string } }

async function getParams(ctx: Ctx) {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return {
    moduleId: encodeURIComponent(p.moduleId),
    blockId: encodeURIComponent(p.blockId),
  }
}

/** Proxies Hatch `POST` personalized quiz submit. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const { moduleId, blockId } = await getParams(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/learn/modules/${moduleId}/blocks/${blockId}/personalized-quiz/submit`)
}

