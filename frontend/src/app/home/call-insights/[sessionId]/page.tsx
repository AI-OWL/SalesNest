'use client'

import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { CallInsightReviewPage } from '@/components/call-capture/CallInsightReviewPage'

export default function CallInsightDetailPage({
  params,
}: {
  params: { sessionId: string }
}) {
  return (
    <ProtectedRoute>
      <AppShell>
        <CallInsightReviewPage sessionId={params.sessionId} />
      </AppShell>
    </ProtectedRoute>
  )
}
