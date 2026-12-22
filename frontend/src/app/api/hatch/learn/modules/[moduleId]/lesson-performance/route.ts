import type { NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

type Ctx = { params: Promise<{ moduleId: string }> } | { params: { moduleId: string } }

/** Proxies Hatch `GET /api/hatch/learn/modules/:id/lesson-performance`. */
export async function GET(req: NextRequest, ctx: Ctx) {
  const p = 'then' in ctx.params ? await ctx.params : ctx.params
  return proxyBackendAuthRequest(
    req,
    `/api/hatch/learn/modules/${encodeURIComponent(p.moduleId)}/lesson-performance`,
  )
}
