import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

/** Proxies Hatch `GET /api/hatch/learn/progress` (enrollment_id or course_id query). */
export async function GET(req: NextRequest) {
  const u = new URL(req.url)
  const qs = u.searchParams.toString()
  const path = qs ? `/api/hatch/learn/progress?${qs}` : '/api/hatch/learn/progress'
  return proxyBackendAuthRequest(req, path)
}
