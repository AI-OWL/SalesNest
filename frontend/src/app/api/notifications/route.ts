import { NextRequest } from 'next/server'
import { proxyNotificationRequest } from '@/lib/server/proxyToBackend'

export async function GET(req: NextRequest) {
  return proxyNotificationRequest(req, '/api/hatch/admin/notifications')
}
