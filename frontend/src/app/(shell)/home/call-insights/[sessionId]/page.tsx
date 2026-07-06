'use client'

import { useParams } from 'next/navigation'
import { CallInsightReviewPage } from '@/components/call-capture/CallInsightReviewPage'

export default function CallInsightDetailPage() {
  const params = useParams()
  const sessionId = params.sessionId as string

  return <CallInsightReviewPage sessionId={sessionId} />
}
