import { type NextRequest } from 'next/server'
import { proxyPracticeJson } from '../_proxy'

export const dynamic = 'force-dynamic'

export function GET(req: NextRequest) {
  return proxyPracticeJson(req, '/api/landing/voice-practice/catalog')
}
