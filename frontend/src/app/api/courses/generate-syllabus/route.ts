import { type NextRequest } from 'next/server'
import { proxyBackendAuthRequest } from '@/lib/server/proxyToBackend'

export async function POST(req: NextRequest) {
  return proxyBackendAuthRequest(req, '/api/courses/generate-syllabus', { method: 'POST' })
}
