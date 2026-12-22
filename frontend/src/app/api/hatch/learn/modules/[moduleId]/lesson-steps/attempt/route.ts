import type { NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ moduleId: string }> } | { params: { moduleId: string } }

/** Proxies Hatch `POST /api/hatch/learn/modules/:id/lesson-steps/attempt`. */
export async function POST(req: NextRequest, ctx: Ctx) {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return proxyBackendAuthRequest(
    req,
    `/api/hatch/learn/modules/${encodeURIComponent(p.moduleId)}/lesson-steps/attempt`,
  )
}
