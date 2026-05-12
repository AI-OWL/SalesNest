import { NextRequest } from 'next/server'
import { proxyNotificationRequest } from '@/lib/server/proxyToBackend'

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  return proxyNotificationRequest(req, `/api/hatch/admin/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    body: '',
  })
}
