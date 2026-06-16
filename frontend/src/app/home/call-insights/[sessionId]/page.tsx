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
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
          <CallInsightReviewPage sessionId={params.sessionId} />
        </div>
      </AppShell>
    </ProtectedRoute>
  )
}
