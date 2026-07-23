import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

/** Proxies Hatch `POST /api/hatch/learn/activities/so-what/grade`. */
export async function POST(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/hatch/learn/activities/so-what/grade')
}
