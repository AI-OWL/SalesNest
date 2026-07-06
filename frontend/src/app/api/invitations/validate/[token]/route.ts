import { NextRequest } from 'next/server'
import { proxyBackendPublicRequest } from '@/lib/server/proxyToBackend'

type RouteParams = { params: Promise<{ token: string }> }

export async function GET(req: NextRequest, { params }: RouteParams) {
  const { token } = await params
  const encoded = encodeURIComponent(decodeURIComponent(token.trim()))
  return proxyBackendPublicRequest(req, `/api/invitations/validate/${encoded}`)
}
