'use client'

import { useRef, useState } from 'react'
import { authFetch } from '@/lib/api/authFetch'
import type { PracticeConfig, RepMode } from '@/types/course-blueprint'

type EvalResult = {
  needsRetry: boolean
  scores: Record<string, number>
  weightedScore: number
  violations: { rule: string; policyRef?: string | null }[]
  feedback: string
}

export function VoicePracticeTab({
  courseId,
  lessonId,
  practice,
  repMode,
}: {
  courseId: string
  lessonId: string
  practice: PracticeConfig
  repMode: RepMode
}) {
  const [transcript, setTranscript] = useState('')
  const [listening, setListening] = useState(false)
  const [result, setResult] = useState<EvalResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const recogRef = useRef<{ stop: () => void } | null>(null)
  const guided = repMode === 'new_hire'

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
      setError('Mic capture is unavailable in this browser. Use the text fallback.')
      return
    }
    const recog = new Speech()
    recog.continuous = true
    recog.interimResults = true
    recog.onresult = (ev) => {
      const text = Array.from(ev.results)
        .map((row) => row[0]?.transcript || '')
        .join(' ')
      setTranscript(text)
    }
    recog.onend = () => setListening(false)
    recogRef.current = recog
    recog.start()
    setListening(true)
  }

  async function submit() {
    setError(null)
    const res = await authFetch<EvalResult>('/api/courses/practice/evaluate', {
      method: 'POST',
      body: JSON.stringify({ courseId, lessonId, transcript, repMode }),
    })
    if (res.error || !res.data) {
      setError(res.error || 'Could not score this attempt')
      return
    }
    setResult(res.data)
  }

  return (
    <div className="space-y-4">
      <p className="text-sn-sm text-[color:var(--t2)]">{practice.persona}</p>
      <p className="rounded-lg bg-[color:var(--s3)] px-3 py-2 text-sn-sm text-[color:var(--t1)]">
        {practice.openingLine}
      </p>
      {guided ? (
        <ul className="list-disc space-y-1 pl-5 text-sn-xs text-[color:var(--t2)]">
          {practice.guardrails.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sn-xs text-[color:var(--t3)]">Unassisted mode — guardrails stay hidden.</p>
      )}
      <textarea
        value={transcript}
        onChange={(e) => setTranscript(e.target.value)}
        rows={5}
        className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)]"
        placeholder="Speak or type your response"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => (listening ? recogRef.current?.stop() : startMic())}
          className="h-9 rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
        >
          {listening ? 'Stop mic' : 'Use mic'}
        </button>
        <button
          type="button"
          onClick={() => void submit()}
          className="h-9 rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white hover:opacity-90"
        >
          Score attempt
        </button>
      </div>
      {error ? <p className="text-sn-sm text-[color:var(--r)]">{error}</p> : null}
      {result ? (
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
            Score {result.weightedScore}
            {result.needsRetry ? ' · Needs retry' : ' · Pass'}
          </p>
          <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{result.feedback}</p>
          {result.violations.length ? (
            <ul className="mt-3 space-y-1 text-sn-xs text-[color:var(--r)]">
              {result.violations.map((item) => (
                <li key={item.rule}>
                  {item.rule}
                  {item.policyRef ? ` · ${item.policyRef}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
