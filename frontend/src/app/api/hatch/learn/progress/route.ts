import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

/** Proxies Hatch `GET /api/hatch/learn/progress` (enrollment_id or course_id query). */
export async function GET(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/hatch/learn/progress')
}
