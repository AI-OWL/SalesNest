import { type NextRequest } from 'next/server'
import { proxyPracticeJson } from '../../_proxy'

export const dynamic = 'force-dynamic'

export function POST(req: NextRequest) {
  return proxyPracticeJson(req, '/api/landing/voice-practice/session/start')
}
