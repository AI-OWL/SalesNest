'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Loader2, Send } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import {
  getUnifiedSession,
  listUnifiedSessions,
  releaseSessionToAdmin,
  type UnifiedSession,
} from '@/features/call-capture/sessionsApi'
import { finalizeCallFromRecall } from '@/features/call-capture/api'
import { CallCoachingReportBody } from '@/features/call-capture/components/CallCoachingReportBody'
import { filterActionableCallInsights, sortCallInsightsNewestFirst } from '@/features/call-capture/sessionUtils'
import { sessionHeaderMeta } from '@/features/call-capture/adminPostCallReviewData'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/PageHeader'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { TeamPageEmptyPanel } from '@/features/team/TeamPageEmptyPanel'
import { cn } from '@/lib/utils'

function sessionStateLabel(state: UnifiedSession['state']) {
  if (state === 'PENDING_REP_REVIEW') return 'Ready to review'
  if (state === 'RELEASED_TO_ADMIN') return 'Released to manager'
  return state.replace(/_/g, ' ').toLowerCase()
}

export function CallInsightReviewPage({ sessionId }: { sessionId: string }) {
  const { getToken, role } = useAuthStore()
  const isAdmin = role === 'admin'
  const [session, setSession] = useState<UnifiedSession | null>(null)
  const [recentSessions, setRecentSessions] = useState<UnifiedSession[]>([])
  const [orgSessions, setOrgSessions] = useState<UnifiedSession[]>([])
  const [loading, setLoading] = useState(true)
  const [fetchingTranscript, setFetchingTranscript] = useState(false)
  const fetchedTranscriptRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [released, setReleased] = useState(false)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setLoading(true)
    try {
      const s = await getUnifiedSession(sessionId, { token })
      setSession(s)
      setNotes(s.rep_feedback || '')
      setReleased(s.state === 'RELEASED_TO_ADMIN')

      if (!isAdmin) {
        try {
          const { sessions } = await listUnifiedSessions({ token })
          const actionable = sortCallInsightsNewestFirst(filterActionableCallInsights(sessions))
          setRecentSessions(actionable)
        } catch {
          setRecentSessions([s])
        }
      } else {
        try {
          const { sessions } = await listUnifiedSessions({ token })
          const actionable = sortCallInsightsNewestFirst(filterActionableCallInsights(sessions))
          setOrgSessions(actionable)
          setRecentSessions(actionable.filter((row) => row.sales_rep_id === s.sales_rep_id))
        } catch {
          setRecentSessions([s])
          setOrgSessions([s])
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load session')
    } finally {
      setLoading(false)
    }
  }, [getToken, sessionId, isAdmin])

  const fetchTranscript = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setFetchingTranscript(true)
    setError(null)
    try {
      await finalizeCallFromRecall(sessionId, { token })
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not fetch transcript')
    } finally {
      setFetchingTranscript(false)
    }
  }, [getToken, sessionId, load])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (loading || !session || fetchedTranscriptRef.current || isAdmin) return
    const empty =
      !session.corrected_transcript?.length &&
      (session.ai_analysis?.summary === 'No transcript captured.' ||
        session.ai_analysis?.rep_coaching?.summary === 'No transcript captured.' ||
        !session.ai_analysis?.summary)
    if (empty) {
      fetchedTranscriptRef.current = true
      void fetchTranscript()
    }
  }, [loading, session, fetchTranscript, isAdmin])

  const adminDescription = useMemo(() => {
    if (!session || !isAdmin) return null
    const meta = sessionHeaderMeta(session)
    return [meta.company, meta.dealType, meta.when, meta.duration].filter(Boolean).join(' · ')
  }, [session, isAdmin])

  const handleRelease = async () => {
    const token = await getToken()
    if (!token) return
    setBusy(true)
    setError(null)
    try {
      await releaseSessionToAdmin(sessionId, notes, { token })
      setReleased(true)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Release failed')
    } finally {
      setBusy(false)
    }
  }

  if (loading || fetchingTranscript) {
    return (
      <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
        <RouteMorphLoading
          label={fetchingTranscript ? 'Fetching transcript from recording' : 'Loading call coaching'}
          variant="embedded"
        />
      </div>
    )
  }

  if (!session) {
    return (
      <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
        <PageHeader
          className="border-b border-[color:var(--line)] bg-transparent"
          relaxedTitleSpacing
          overline={CALL_CAPTURE_REVIEW.pageOverline}
          title="Call not found"
          description="This session may have been removed or you may not have access."
          backHref="/home/call-insights"
          backLabel="Back to call coaching"
        />
        <div className="mx-auto w-full max-w-[1400px] px-7 pb-12 pt-2">
          <TeamPageEmptyPanel
            icon={CheckCircle2}
            title="Session unavailable"
            description={error || 'We could not load this call review.'}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <PageHeader
        className="border-b border-[color:var(--line)] bg-transparent"
        relaxedTitleSpacing
        overline={CALL_CAPTURE_REVIEW.pageOverline}
        title={
          isAdmin
            ? session.sales_rep_name || 'Manager review'
            : 'Post-call review'
        }
        description={
          isAdmin
            ? adminDescription || 'Review rep performance and prepare for your next 1:1.'
            : 'Review your performance, transcript, and trends from this call.'
        }
        backHref="/home/call-insights"
        backLabel="Back to call coaching"
        actions={
          isAdmin ? undefined : (
            <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-semibold capitalize text-[color:var(--t2)]">
              {sessionStateLabel(session.state)}
            </span>
          )
        }
      />

      <div className="mx-auto w-full max-w-[1400px] space-y-4 px-7 pb-12 pt-6">
        <CallCoachingReportBody
          session={session}
          variant={isAdmin ? 'admin' : 'rep'}
          recentSessions={recentSessions}
          orgSessions={orgSessions}
          onSessionUpdate={setSession}
          showTranscriptRetry
          onRetryTranscript={() => void fetchTranscript()}
        />

        {!isAdmin ? (
          <section
            className={cn(
              'rounded-[12px] border p-5 shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
              released
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : 'border-[color:var(--line2)] bg-[color:var(--s3)]',
            )}
          >
            <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Approval control room</h2>
            {released ? (
              <div className="mt-3 flex items-center gap-2 text-[13px] text-emerald-300">
                <CheckCircle2 className="size-4" />
                Released to dashboard for admin review.
              </div>
            ) : (
              <>
                <label className="mt-3 block text-[11px] text-[color:color-mix(in_oklab,var(--t2)_68%,var(--t1)_32%)]">
                  Add manager context notes (optional)
                </label>
                <textarea
                  className="mt-1 w-full rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2 text-[13px] text-[color:var(--t1)]"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Context your manager should know before reviewing…"
                />
                <Button
                  className="mt-3 rounded-[10px]"
                  disabled={busy || session.state !== 'PENDING_REP_REVIEW'}
                  onClick={() => void handleRelease()}
                >
                  {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}
                  Release to dashboard for admin review
                </Button>
              </>
            )}
          </section>
        ) : null}

        {error ? <p className="text-[12px] text-red-400">{error}</p> : null}
      </div>
    </div>
  )
}
