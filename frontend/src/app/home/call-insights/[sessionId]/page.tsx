'use client'

import { useParams } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { CallInsightReviewPage } from '@/components/call-capture/CallInsightReviewPage'

export default function CallInsightDetailPage() {
  const params = useParams()
  const sessionId = params.sessionId as string

  return (
    <ProtectedRoute>
      <AppShell>
        <CallInsightReviewPage sessionId={sessionId} />
      </AppShell>
    </ProtectedRoute>
  )
}
