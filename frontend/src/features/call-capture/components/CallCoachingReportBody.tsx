'use client'

import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import { AdminPostCallReview } from '@/features/call-capture/components/AdminPostCallReview'
import { RepPostCallReview } from '@/features/call-capture/components/RepPostCallReview'

type CallCoachingReportBodyProps = {
  session: UnifiedSession
  variant?: 'rep' | 'admin'
  recentSessions?: UnifiedSession[]
  orgSessions?: UnifiedSession[]
  onSessionUpdate?: (session: UnifiedSession) => void
  onRetryTranscript?: () => void
  showTranscriptRetry?: boolean
}

/** Routes to the rep post-call review or the manager coaching review. */
export function CallCoachingReportBody({
  session,
  variant = 'rep',
  recentSessions,
  orgSessions,
  onSessionUpdate,
  onRetryTranscript,
  showTranscriptRetry = false,
}: CallCoachingReportBodyProps) {
  if (variant === 'admin') {
    return (
      <AdminPostCallReview
        session={session}
        repRecentSessions={recentSessions}
        orgSessions={orgSessions}
        onSessionUpdate={onSessionUpdate}
      />
    )
  }

  return (
    <RepPostCallReview
      session={session}
      recentSessions={recentSessions}
      onRetryTranscript={onRetryTranscript}
      showTranscriptRetry={showTranscriptRetry}
    />
  )
}
