import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

/** Proxies Hatch `POST` — rep home coaching brief. */
export async function POST(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/hatch/learn/rep-home/coaching-brief')
}

