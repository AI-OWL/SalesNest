import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

/** Proxies Hatch `GET` — org readiness. */
export async function GET(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/hatch/learn/org-readiness')
}

