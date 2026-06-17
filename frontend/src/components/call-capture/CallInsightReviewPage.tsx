'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Loader2, ClipboardList, Send } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import {
  getUnifiedSession,
  releaseSessionToAdmin,
  type UnifiedSession,
} from '@/features/call-capture/sessionsApi'
import { finalizeCallFromRecall } from '@/features/call-capture/api'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

function formatMs(ms?: number) {
  if (ms == null) return ''
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function CallInsightReviewPage({ sessionId }: { sessionId: string }) {
  const router = useRouter()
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
      <div className="flex items-center gap-2 text-[13px] text-[color:var(--t2)]">
        <Loader2 className="size-4 animate-spin" />
        {fetchingTranscript ? 'Fetching transcript from recording…' : 'Loading…'}
      </div>
    )
  }

  if (!session) {
    return <p className="text-[13px] text-red-400">{error || 'Session not found'}</p>
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <ClipboardList className="size-5 text-[color:var(--blue)]" />
          <h1 className="text-xl font-semibold text-[color:var(--t1)]">
            {session.client_name || 'Your call'}
          </h1>
          <span className="ml-auto rounded-full border border-[color:var(--line)] px-2 py-0.5 text-[10px] uppercase tracking-wide text-[color:var(--t3)]">
            {session.state.replace(/_/g, ' ')}
          </span>
        </div>
        <p className="text-[12px] text-[color:var(--t3)]">
          Only you can see this until you share it with your manager
        </p>
      </header>

      {session.ai_analysis?.summary ? (
        <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
          <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Summary</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
            {session.ai_analysis.summary}
          </p>
          {session.ai_analysis.summary === 'No transcript captured.' ? (
            <Button variant="outline" size="sm" className="mt-3" onClick={() => void fetchTranscript()}>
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
        <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
          <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Transcript corrections</h2>
          <ul className="mt-3 space-y-3">
            {session.transcript_corrections.map((c, i) => (
              <li key={i} className="rounded-lg bg-[color:var(--s3)] px-3 py-2 text-[12px]">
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
        <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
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

      <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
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

      <section
        className={cn(
          'rounded-xl border p-4',
          released
            ? 'border-emerald-500/30 bg-emerald-500/10'
            : 'border-[color:var(--line)] bg-[color:var(--s2)]',
        )}
      >
        <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">
          Approval control room
        </h2>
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
            <Button className="mt-3" disabled={busy || session.state !== 'PENDING_REP_REVIEW'} onClick={() => void handleRelease()}>
              {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Send className="mr-2 size-4" />}
              Release to dashboard for admin review
            </Button>
          </>
        )}
      </section>

      {error ? <p className="text-[12px] text-red-400">{error}</p> : null}

      <Button variant="outline" onClick={() => router.push('/home/call-insights')}>
        Back to call insights
      </Button>
    </div>
  )
}
