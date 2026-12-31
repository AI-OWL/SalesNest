import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

export async function POST(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/v1/courses/drafts', { method: 'POST' })
}
