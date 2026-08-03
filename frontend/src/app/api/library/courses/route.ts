import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

/** List courses , proxied to Hatch `GET /api/hatch/courses/list`. */
export async function GET(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/hatch/courses/list')
}

/** Create draft course , proxied to Hatch `POST /api/hatch/courses/create`. */
export async function POST(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/hatch/courses/create', { method: 'POST' })
}
