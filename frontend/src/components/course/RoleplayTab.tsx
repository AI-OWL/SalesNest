'use client'

import { useEffect, useRef, useState } from 'react'
import { authFetch } from '@/lib/api/authFetch'
import type { FaqItem, PracticeConfig, RepMode } from '@/types/course-blueprint'
import { cn } from '@/lib/utils'

type EvalResult = {
  needsRetry: boolean
  scores: Record<string, number>
  weightedScore: number
  violations: { rule: string; policyRef?: string | null }[]
  feedback: string
}

type CoachResult = {
  source: string
  faqs: FaqItem[]
  coachNote: string
}

type TurnResult = {
  source: string
  customerLine: string
  done: boolean
}

type ChatLine = { role: 'customer' | 'rep'; content: string }

export function RoleplayTab({
  courseId,
  lessonId,
  practice,
  faqs,
  repMode,
}: {
  courseId: string
  lessonId: string
  practice: PracticeConfig
  faqs?: FaqItem[]
  repMode: RepMode
}) {
  const [primer, setPrimer] = useState<FaqItem[]>(faqs || [])
  const [coachNote, setCoachNote] = useState('Read the likely questions first, then roleplay by voice or typing.')
  const [coachSource, setCoachSource] = useState('grounded')
  const [openFaq, setOpenFaq] = useState<string | null>(faqs?.[0]?.question ?? null)
  const [started, setStarted] = useState(false)
  const [mode, setMode] = useState<'voice' | 'type'>('voice')
  const [draft, setDraft] = useState('')
  const [lines, setLines] = useState<ChatLine[]>([])
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<EvalResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recogRef = useRef<{ stop: () => void } | null>(null)
  const guided = repMode === 'new_hire'

  useEffect(() => {
    setPrimer(faqs || [])
    setOpenFaq(faqs?.[0]?.question ?? null)
    setStarted(false)
    setLines([])
    setResult(null)
    void authFetch<CoachResult>('/api/courses/practice/coach', {
      method: 'POST',
      body: JSON.stringify({ courseId, lessonId }),
    }).then((res) => {
      if (!res.data?.faqs?.length) return
      setPrimer(res.data.faqs)
      setCoachNote(res.data.coachNote)
      setCoachSource(res.data.source)
      setOpenFaq(res.data.faqs[0]?.question ?? null)
    })
  }, [courseId, faqs, lessonId])

  function startMic() {
    const Speech = (window as unknown as { webkitSpeechRecognition?: new () => {
      continuous: boolean
      interimResults: boolean
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
      onend: (() => void) | null
      start: () => void
      stop: () => void
    } }).webkitSpeechRecognition
    if (!Speech) {
      setError('Mic capture is unavailable in this browser. Switch to typing.')
      setMode('type')
      return
    }
    const recog = new Speech()
    recog.continuous = true
    recog.interimResults = true
    recog.onresult = (ev) => {
      const text = Array.from(ev.results)
        .map((row) => row[0]?.transcript || '')
        .join(' ')
      setDraft(text)
    }
    recog.onend = () => setListening(false)
    recogRef.current = recog
    recog.start()
    setListening(true)
  }

  async function startRoleplay() {
    setBusy(true)
    setError(null)
    setStarted(true)
    const res = await authFetch<TurnResult>('/api/courses/practice/turn', {
      method: 'POST',
      body: JSON.stringify({ courseId, lessonId, messages: [] }),
    })
    setBusy(false)
    const opening = res.data?.customerLine || practice.openingLine
    setLines([{ role: 'customer', content: opening }])
  }

  async function sendReply() {
    const text = draft.trim()
    if (!text) return
    const nextLines: ChatLine[] = [...lines, { role: 'rep', content: text }]
    setLines(nextLines)
    setDraft('')
    setBusy(true)
    setError(null)
    const res = await authFetch<TurnResult>('/api/courses/practice/turn', {
      method: 'POST',
      body: JSON.stringify({ courseId, lessonId, messages: nextLines }),
    })
    setBusy(false)
    if (res.error || !res.data) {
      setError(res.error || 'Customer turn failed')
      return
    }
    setLines([...nextLines, { role: 'customer', content: res.data.customerLine }])
  }

  async function score() {
    const transcript = lines
      .filter((line) => line.role === 'rep')
      .map((line) => line.content)
      .join('\n')
    if (!transcript.trim()) {
      setError('Reply to the customer before scoring.')
      return
    }
    setBusy(true)
    const res = await authFetch<EvalResult>('/api/courses/practice/evaluate', {
      method: 'POST',
      body: JSON.stringify({ courseId, lessonId, transcript, repMode }),
    })
    setBusy(false)
    if (res.error || !res.data) {
      setError(res.error || 'Could not score this attempt')
      return
    }
    setResult(res.data)
  }

  return (
    <div className="space-y-4">
      <section className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
        <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">Questions and objections you will hear</h2>
        <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
          {coachNote}
          {coachSource === 'openai' ? ' Coaching rewritten for this lesson.' : ''}
        </p>
        <div className="mt-3 space-y-2">
          {primer.map((item) => {
            const open = openFaq === item.question
            return (
              <button
                key={item.question}
                type="button"
                onClick={() => setOpenFaq(open ? null : item.question)}
                className="block w-full rounded-[12px] border border-[color:var(--line2)] px-3 py-2 text-left hover:bg-[color:var(--s3)]"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                  {item.kind === 'objection' ? 'Objection' : 'FAQ'}
                </p>
                <p className="mt-0.5 text-sn-sm font-semibold text-[color:var(--t1)]">{item.question}</p>
                {open ? (
                  <div className="mt-2 space-y-1">
                    <p className="text-sn-sm text-[color:var(--t2)]">{item.answer}</p>
                    {guided && item.sayThis ? (
                      <p className="text-sn-sm text-[color:var(--t1)]">
                        <span className="font-semibold">Say this: </span>
                        {item.sayThis}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </button>
            )
          })}
        </div>
      </section>

      {!started ? (
        <button
          type="button"
          onClick={() => void startRoleplay()}
          disabled={busy}
          className="h-10 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
        >
          Start customer roleplay
        </button>
      ) : (
        <section className="space-y-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{practice.persona}</p>
              <p className="text-sn-xs text-[color:var(--t3)]">Roleplay by voice or typing.</p>
            </div>
            <div className="flex rounded-lg border border-[color:var(--line2)] p-0.5">
              {(
                [
                  ['voice', 'Voice'],
                  ['type', 'Type'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
                    mode === id ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {guided ? (
            <ul className="list-disc space-y-1 pl-5 text-sn-xs text-[color:var(--t2)]">
              {practice.guardrails.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sn-xs text-[color:var(--t3)]">Unassisted mode — guardrails stay hidden.</p>
          )}
          <div className="space-y-2">
            {lines.map((line, index) => (
              <div
                key={`${line.role}-${index}`}
                className={cn(
                  'rounded-[12px] px-3 py-2 text-sn-sm',
                  line.role === 'customer'
                    ? 'bg-[color:var(--s3)] text-[color:var(--t1)]'
                    : 'bg-[color:var(--bt)] text-[color:var(--t1)]',
                )}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                  {line.role === 'customer' ? 'Customer' : 'You'}
                </p>
                <p className="mt-0.5">{line.content}</p>
              </div>
            ))}
          </div>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={4}
            className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)]"
            placeholder={mode === 'voice' ? 'Speak, then send your reply' : 'Type your reply to the customer'}
          />
          <div className="flex flex-wrap gap-2">
            {mode === 'voice' ? (
              <button
                type="button"
                onClick={() => (listening ? recogRef.current?.stop() : startMic())}
                className="h-9 rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
              >
                {listening ? 'Stop mic' : 'Use mic'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void sendReply()}
              disabled={busy || !draft.trim()}
              className="h-9 rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              Send reply
            </button>
            <button
              type="button"
              onClick={() => void score()}
              disabled={busy}
              className="h-9 rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            >
              Score conversation
            </button>
          </div>
        </section>
      )}
      {error ? <p className="text-sn-sm text-[color:var(--r)]">{error}</p> : null}
      {result ? (
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
            Score {result.weightedScore}
            {result.needsRetry ? ' · Needs retry' : ' · Pass'}
          </p>
          <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{result.feedback}</p>
        </div>
      ) : null}
    </div>
  )
}
