import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

/** Proxies Hatch `POST` — capstone voice session. */
export async function POST(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/hatch/learn/capstone/voice-session')
}

