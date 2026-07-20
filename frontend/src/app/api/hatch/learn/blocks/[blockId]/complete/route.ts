import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ blockId: string }> } | { params: { blockId: string } }

async function getBlockId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return encodeURIComponent(p.blockId)
}

/** Proxies Hatch `POST /api/hatch/learn/blocks/:id/complete`. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const blockId = await getBlockId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/learn/blocks/${blockId}/complete`)
}
