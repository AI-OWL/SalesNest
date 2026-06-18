'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Loader2, Send } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import {
  getUnifiedSession,
  releaseSessionToAdmin,
  type UnifiedSession,
} from '@/features/call-capture/sessionsApi'
import { finalizeCallFromRecall } from '@/features/call-capture/api'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/PageHeader'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { TeamPageEmptyPanel } from '@/features/team/TeamPageEmptyPanel'
import { cn } from '@/lib/utils'

function formatMs(ms?: number) {
  if (ms == null) return ''
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

function sessionStateLabel(state: UnifiedSession['state']) {
  return state.replace(/_/g, ' ').toLowerCase()
}

export function CallInsightReviewPage({ sessionId }: { sessionId: string }) {
  const { getToken } = useAuthStore()
  const [session, setSession] = useState<UnifiedSession | null>(null)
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
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load session')
    } finally {
      setLoading(false)
    }
  }, [getToken, sessionId])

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
    if (loading || !session || fetchedTranscriptRef.current) return
    const empty =
      !session.corrected_transcript?.length &&
      (session.ai_analysis?.summary === 'No transcript captured.' || !session.ai_analysis?.summary)
    if (empty) {
      fetchedTranscriptRef.current = true
      void fetchTranscript()
    }
  }, [loading, session, fetchTranscript])

  const handleRelease = async () => {
    const token = await getToken()
    if (!token) return
    setBusy(true)
    setError(null)
    try {
      await releaseSessionToAdmin(sessionId, notes, { token })
      setReleased(true)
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
          label={fetchingTranscript ? 'Fetching transcript from recording' : 'Loading call insight'}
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
          overline={CALL_CAPTURE_REVIEW.navLabel}
          title="Call not found"
          description="This session may have been removed or you may not have access."
          backHref="/home/call-insights"
          backLabel="Back to call insights"
        />
        <div className="mx-auto w-full max-w-[960px] px-7 pb-12 pt-2">
          <TeamPageEmptyPanel
            icon={CheckCircle2}
            title="Session unavailable"
            description={error || 'We could not load this call insight.'}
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
        overline={CALL_CAPTURE_REVIEW.navLabel}
        title={session.client_name || 'Your call'}
        description="Only you can see this until you share it with your manager."
        backHref="/home/call-insights"
        backLabel="Back to call insights"
        actions={
          <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[11px] font-semibold capitalize text-[color:var(--t2)]">
            {sessionStateLabel(session.state)}
          </span>
        }
      />

      <div className="mx-auto w-full max-w-[960px] space-y-4 px-7 pb-12 pt-2">
        {session.ai_analysis?.summary ? (
          <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
            <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Summary</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
              {session.ai_analysis.summary}
            </p>
            {session.ai_analysis.summary === 'No transcript captured.' ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-3 rounded-[10px]"
                onClick={() => void fetchTranscript()}
              >
                Try fetching transcript again
              </Button>
            ) : null}
            {session.ai_analysis.overall_score != null ? (
              <p className="mt-2 text-[12px] text-[color:var(--t3)]">
                Overall score: {session.ai_analysis.overall_score}/10
              </p>
            ) : null}
          </section>
        ) : null}

        {session.transcript_corrections?.length ? (
          <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
            <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Transcript corrections</h2>
            <ul className="mt-3 space-y-3">
              {session.transcript_corrections.map((c, i) => (
                <li key={i} className="rounded-lg bg-[color:var(--s2)] px-3 py-2 text-[12px]">
                  {c.start_ms != null ? (
                    <span className="mr-2 font-mono text-[10px] text-[color:var(--t3)]">
                      {formatMs(c.start_ms)}
                    </span>
                  ) : null}
                  <span className="line-through text-[color:var(--t3)]">{c.original}</span>
                  <span className="mx-2 text-[color:var(--t3)]">→</span>
                  <span className="text-[color:var(--t1)]">{c.corrected}</span>
                  {c.reason ? (
                    <p className="mt-1 text-[10px] text-[color:var(--t3)]">{c.reason}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {session.tactical_corrections?.length ? (
          <section className="rounded-[12px] border border-amber-500/20 bg-amber-500/5 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.22)]">
            <h2 className="text-[13px] font-semibold text-amber-200">Tactical corrections</h2>
            <ul className="mt-3 space-y-3">
              {session.tactical_corrections.map((t, i) => (
                <li key={i} className="text-[12px] leading-relaxed">
                  <p className="font-medium text-[color:var(--t1)]">&ldquo;{t.passage}&rdquo;</p>
                  <p className="mt-1 text-[color:var(--t2)]">{t.issue}</p>
                  <p className="mt-1 text-emerald-300">Better: {t.better_approach}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {session.corrected_transcript?.length ? (
          <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
            <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Corrected transcript</h2>
            <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-[12px]">
              {session.corrected_transcript.map((line, i) => (
                <li key={i} className="flex gap-2">
                  <span className="shrink-0 font-mono text-[10px] text-[color:var(--t3)]">
                    {formatMs(line.start_ms)}
                  </span>
                  <span className="shrink-0 font-medium capitalize text-[color:var(--blue)]">
                    {line.speaker}:
                  </span>
                  <span className="text-[color:var(--t2)]">{line.text}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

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
              <label className="mt-3 block text-[11px] text-[color:var(--t3)]">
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

        {error ? <p className="text-[12px] text-red-400">{error}</p> : null}
      </div>
    </div>
  )
}
