import { proxyNotificationRequest } from '@/lib/server/proxyToBackend'
import { type NextRequest } from 'next/server'

export async function POST(req: NextRequest) {
  return proxyNotificationRequest(req, '/api/hatch/admin/course/generate-modules', {
    method: 'POST',
  })
}