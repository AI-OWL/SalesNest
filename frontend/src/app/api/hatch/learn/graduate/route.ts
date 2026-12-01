import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

/** Proxies Hatch `POST` — graduate enrollment. */
export async function POST(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/hatch/learn/graduate')
}

