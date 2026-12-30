'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Flag, Loader2, SearchX } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import {
  getUnifiedSession,
  listUnifiedSessions,
  releaseSessionToAdmin,
  updateManagerReview,
  type UnifiedSession,
} from '@/features/call-capture/sessionsApi'
import { finalizeCallFromRecall } from '@/features/call-capture/api'
import { CallCoachingReportBody, ReviewCard } from '@/features/call-capture/components/CallCoachingReportBody'
import { CallStatus, callSource } from '@/features/call-capture/components/CallCoachingReviewsPanel'
import { callDurationLabel, callInsightTitle, callIssue, sortCallInsightsNewestFirst } from '@/features/call-capture/sessionUtils'
import { useCall, useCallAction } from '@/features/call-review/api'
import { callWhen, CoachingHeader, EmptyState, INK, joined, MUTED, SECTION_LABEL } from '@/features/call-review/ui'
import { FOCUS_RING, InlineError, PRIMARY_BTN, QUIET_BTN, useHuddleToast } from '@/components/overview/huddleUi'
import { cn } from '@/lib/utils'

const Spin = () => <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />

export function CallInsightReviewPage({ sessionId }: { sessionId: string }) {
  const router = useRouter()
  const { getToken, role } = useAuthStore()
  const isAdmin = role === 'admin'
  const [session, setSession] = useState<UnifiedSession | null>(null)
  const [recent, setRecent] = useState<UnifiedSession[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const autoFetched = useRef(false)

  const issue = session ? callIssue(session) : null
  const active = session?.state === 'LIVE' || session?.state === 'PROCESSING'
  const reviewable = Boolean(session) && !active && !issue
  const { data: review } = useCall(isAdmin && reviewable ? sessionId : null)
  const toast = useHuddleToast()
  const assign = useCallAction(toast.show)

  const load = useCallback(async () => {
    const token = await getToken()
    if (!token) return null
    try {
      const s = await getUnifiedSession(sessionId, { token })
      setSession(s)
      setNotes(s.rep_feedback || '')
      return s
    } catch {
      setSession(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [getToken, sessionId])

  useEffect(() => {
    setLoading(true)
    setError(null)
    setRecent([])
    void load().then(async (s) => {
      const token = await getToken()
      if (!s || !token) return
      const res = await listUnifiedSessions({ token }).catch(() => null)
      if (res) setRecent(sortCallInsightsNewestFirst(res.sessions.filter((r) => r.sales_rep_id === s.sales_rep_id)))
    })
  }, [load, getToken])

  const run = async (task: (token: string) => Promise<void>, failure: string) => {
    const token = await getToken()
    if (!token) return
    setBusy(true)
    setError(null)
    try {
      await task(token)
    } catch {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  const fetchTranscript = useCallback(async (quiet = false) => {
    const token = await getToken()
    if (!token) return
    setBusy(true)
    setError(null)
    try {
      const res = await finalizeCallFromRecall(sessionId, { token })
      const s = await load()
      if (!quiet && s && callIssue(s)?.kind === 'missed') {
        setError(res.status === 'waiting' ? 'The transcript is still being prepared. Try again in a few minutes.' : 'We still could not find a transcript for this call.')
      }
    } catch {
      if (!quiet) setError("Couldn't fetch the transcript. Try again.")
    } finally {
      setBusy(false)
    }
  }, [getToken, sessionId, load])

  const canRetry = Boolean(issue?.canRetry)
  useEffect(() => {
    if (!canRetry || isAdmin || autoFetched.current) return
    autoFetched.current = true
    void fetchTranscript(true)
  }, [canRetry, isAdmin, fetchTranscript])

  const listHref = isAdmin ? '/home/call-insights?tab=reviews' : '/home/call-insights'
  const back = () => (window.history.length > 1 ? router.back() : router.push(listHref))
  const when = session?.started_at || session?.ended_at

  const share = session && !isAdmin && session.state === 'PENDING_REP_REVIEW' ? (
    <ReviewCard title="Share with your manager">
      <textarea
        aria-label="Note for your manager"
        className={cn('w-full resize-y rounded-lg border border-[color:var(--line2)] bg-transparent px-3 py-2 text-[13px] placeholder:text-[color:var(--t3)]', INK, FOCUS_RING)}
        rows={3}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Add a note for your manager (optional)"
      />
      <button
        type="button"
        className={PRIMARY_BTN}
        disabled={busy}
        onClick={() =>
          void run(async (token) => {
            const s = await releaseSessionToAdmin(sessionId, notes.trim(), { token })
            setSession({ ...session, ...s, sales_rep_name: session.sales_rep_name })
            toast.show('Shared with your manager')
          }, "Couldn't share this call. Try again.")
        }
      >
        {busy ? <Spin /> : null}
        Share call
      </button>
    </ReviewCard>
  ) : null

  return (
    <div className="sn-coaching sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <div className="w-full min-w-0 px-4 pb-12 sm:px-7">
        <CoachingHeader
          title={loading ? 'Call review' : session ? callInsightTitle(session) : 'Call not found'}
          onBack={back}
          meta={
            session && !loading ? (
              <>
                <span>{joined(isAdmin && session.sales_rep_name, when && callWhen(when), callSource(session), !active && callDurationLabel(session))}</span>
                <CallStatus session={session} />
                {isAdmin && reviewable && !session.rep_viewed_at ? <span>Rep hasn&apos;t opened this</span> : null}
              </>
            ) : null
          }
          actions={
            session && !loading && isAdmin && reviewable ? (
              <>
                <button
                  type="button"
                  className={QUIET_BTN}
                  aria-pressed={Boolean(session.flagged_for_1on1)}
                  disabled={busy}
                  onClick={() =>
                    void run(async (token) => {
                      const s = await updateManagerReview(sessionId, { flagged_for_1on1: !session.flagged_for_1on1 }, { token })
                      setSession({ ...session, ...s, sales_rep_name: session.sales_rep_name })
                    }, "Couldn't update the flag. Try again.")
                  }
                >
                  <Flag className={cn('size-3.5', session.flagged_for_1on1 && 'fill-current text-[color:var(--a)]')} aria-hidden />
                  {session.flagged_for_1on1 ? 'Flagged for 1:1' : 'Flag for 1:1'}
                </button>
                {review?.assigned_scenario_id ? (
                  <Link href={`/training?scenario=${review.assigned_scenario_id}`} className={QUIET_BTN}>
                    <CheckCircle2 className="size-3.5 text-[color:var(--g)]" aria-hidden />
                    Open assigned roleplay
                  </Link>
                ) : review?.can_assign ? (
                  <button
                    type="button"
                    className={PRIMARY_BTN}
                    disabled={assign.isPending}
                    onClick={() => assign.mutate({ id: sessionId, repName: review.rep_name, assign: true })}
                  >
                    {assign.isPending ? <Spin /> : null}
                    Assign roleplay
                  </button>
                ) : null}
              </>
            ) : null
          }
        />

        <div className="flex flex-col gap-4">
          {error || assign.error ? (
            <InlineError message={error ?? assign.error?.message ?? ''} onDismiss={() => { setError(null); assign.reset() }} />
          ) : null}

          {loading ? (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]" aria-busy="true" aria-label="Loading call review">
              <div className="sn-sk h-64 rounded-[14px]" />
              <div className="sn-sk h-64 rounded-[14px]" />
            </div>
          ) : !session ? (
            <EmptyState icon={SearchX} title="We couldn't open this call" text="It may have been removed, or you may not have access.">
              <button type="button" className={QUIET_BTN} onClick={() => { setLoading(true); void load() }}>Try again</button>
              <Link href={listHref} className={PRIMARY_BTN}>Back to calls</Link>
            </EmptyState>
          ) : active ? (
            <EmptyState icon={Loader2} title="This call is still being processed" text="The summary will be here once the call ends and the analysis finishes.">
              <button type="button" className={QUIET_BTN} onClick={() => void load()}>Check again</button>
            </EmptyState>
          ) : issue?.kind === 'missed' ? (
            <div className="max-w-2xl">
              <ReviewCard title={issue.short}>
                <p className={cn('text-[14px] leading-relaxed', INK)}>{issue.reason}</p>
                <p className={cn('text-[13px] leading-relaxed', MUTED)}>Nothing was recorded, so there is no score, summary, or transcript to review.</p>
                <div className="space-y-1 pt-1">
                  <h3 className={SECTION_LABEL}>{canRetry ? 'What to try' : 'For next time'}</h3>
                  <p className={cn('text-[13px] leading-relaxed', INK)}>{issue.next}</p>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {canRetry ? (
                    <button type="button" className={PRIMARY_BTN} disabled={busy} onClick={() => void fetchTranscript()}>
                      {busy ? <Spin /> : null}
                      Fetch transcript again
                    </button>
                  ) : null}
                  <button type="button" className={canRetry ? QUIET_BTN : PRIMARY_BTN} onClick={back}>Back to calls</button>
                  <Link href="/settings/integrations?tab=call-capture" className={QUIET_BTN}>Call capture settings</Link>
                </div>
              </ReviewCard>
            </div>
          ) : (
            <CallCoachingReportBody key={session.id} session={session} isAdmin={isAdmin} recent={recent} aside={share} />
          )}
        </div>
      </div>
      {toast.node}
    </div>
  )
}
