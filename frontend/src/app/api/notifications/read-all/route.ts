import { NextRequest } from 'next/server'
import { proxyNotificationRequest } from '@/lib/server/proxyToBackend'

export async function POST(req: NextRequest) {
  return proxyNotificationRequest(req, '/api/notifications/read-all', { method: 'POST', body: '' })
}
