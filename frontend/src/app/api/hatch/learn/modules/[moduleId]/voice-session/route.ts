import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ moduleId: string }> } | { params: { moduleId: string } }

async function getModuleId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return encodeURIComponent(p.moduleId)
}

/** Proxies Hatch `POST /api/hatch/learn/modules/:id/voice-session` (start module voice assessment). */
export async function POST(req: NextRequest, ctx: Ctx) {
  const moduleId = await getModuleId(ctx)
  return proxyBackendAuthRequest(req, `/api/hatch/learn/modules/${moduleId}/voice-session`)
}
