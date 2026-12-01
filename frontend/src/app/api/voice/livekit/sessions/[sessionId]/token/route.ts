import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ sessionId: string }> } | { params: { sessionId: string } }

async function getSessionId(ctx: Ctx): Promise<string> {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return encodeURIComponent(p.sessionId)
}

/** Proxies `POST /api/voice/livekit/sessions/:id/token` (LiveKit join token). */
export async function POST(req: NextRequest, ctx: Ctx) {
  const sessionId = await getSessionId(ctx)
  return proxyBackendAuthRequest(
    req,
    `/api/voice/livekit/sessions/${sessionId}/token`,
  )
}