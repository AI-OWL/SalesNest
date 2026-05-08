import { proxyNotificationRequest } from '@/lib/server/proxyToBackend'
import { type NextRequest } from 'next/server'

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params
  return proxyNotificationRequest(req, `/api/hatch/admin/course/${id}/publish`, {
    method: 'POST',
  })
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params
  return proxyNotificationRequest(req, `/api/hatch/admin/course/${id}`, {
    method: 'GET',
  })
}