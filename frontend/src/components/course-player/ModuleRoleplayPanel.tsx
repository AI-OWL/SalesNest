'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authFetch } from '@/lib/api/authFetch'
import type { PlayerProgress, RoleplayAnalysis, RoleplayPrompt } from '@/lib/course-schema'
import { cn } from '@/lib/utils'

type EvalResult = {
  needsRetry: boolean
  scores: Record<string, number>
  weightedScore: number
  violations: { rule: string }[]
  feedback: string
}

type TurnResult = {
  customerLine: string
}

export function ModuleRoleplayPanel({
  courseId,
  lessonId,
  moduleIndex,
  prompt,
  progress,
  scoreId,
  onChange,
}: {
  courseId: string
  lessonId: string | null
  moduleIndex: number
  prompt: RoleplayPrompt
  progress: PlayerProgress
  scoreId: string
  onChange: (next: PlayerProgress) => void
}) {
  const router = useRouter()
  const [draft, setDraft] = useState('')
  const [lines, setLines] = useState<{ role: 'customer' | 'rep'; content: string }[]>([
    { role: 'customer', content: prompt.openingLine },
  ])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const analysis = progress.roleplayAnalysis[scoreId]

  async function sendReply() {
    const text = draft.trim()
    if (!text || !lessonId) return
    const nextLines = [...lines, { role: 'rep' as const, content: text }]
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
    if (!transcript.trim() || !lessonId) {
      setError('Reply to the customer before scoring.')
      return
    }
    setBusy(true)
    const res = await authFetch<EvalResult>('/api/courses/practice/evaluate', {
      method: 'POST',
      body: JSON.stringify({ courseId, lessonId, transcript, repMode: 'new_hire' }),
    })
    setBusy(false)
    if (res.error || !res.data) {
      setError(res.error || 'Could not score this attempt')
      return
    }
    const next: RoleplayAnalysis = {
      score: res.data.weightedScore,
      passed: res.data.weightedScore >= 80 && !res.data.needsRetry,
      feedback: res.data.feedback,
      scores: res.data.scores,
      violations: (res.data.violations || []).map((item) => item.rule),
    }
    onChange({
      ...progress,
      scores: { ...progress.scores, [scoreId]: next.score },
      roleplayAnalysis: { ...progress.roleplayAnalysis, [scoreId]: next },
    })
    void authFetch(`/api/courses/${encodeURIComponent(courseId)}/player-score`, {
      method: 'POST',
      body: JSON.stringify({
        moduleIndex,
        kind: 'roleplay',
        score: next.score,
        passed: next.passed,
      }),
    })
  }

  async function startVoice() {
    setBusy(true)
    setError(null)
    const params = new URLSearchParams(window.location.search)
    params.set('lms_rp', String(moduleIndex))
    const returnTo = `${window.location.pathname}?${params.toString()}`
    const res = await authFetch<{ session_id: string }>(
      `/api/courses/${encodeURIComponent(courseId)}/modules/${moduleIndex}/voice-session`,
      {
        method: 'POST',
        body: JSON.stringify({ returnTo, title: prompt.title, openingLine: prompt.openingLine, goal: prompt.goal }),
      },
    )
    setBusy(false)
    if (res.data?.session_id) {
      router.push(`/training/${res.data.session_id}?return_to=${encodeURIComponent(returnTo)}`)
      return
    }
    setError(res.error || 'Voice role play could not start. Continue by typing.')
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[12px] bg-[color:var(--bt)] px-4 py-3">
        <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">{prompt.persona}</p>
        <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t1)]">{prompt.goal}</p>
        {prompt.objections.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sn-xs text-[color:var(--t2)]">
            {prompt.objections.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="space-y-2">
        {lines.map((line, index) => (
          <div
            key={`${line.role}-${index}`}
            className={cn('rounded-[12px] px-3 py-2 text-sn-sm', line.role === 'customer' ? 'bg-[color:var(--s3)]' : 'bg-[color:var(--bt)]')}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {line.role === 'customer' ? 'Customer' : 'You'}
            </p>
            <p className="mt-0.5 text-[color:var(--t1)]">{line.content}</p>
          </div>
        ))}
      </div>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        rows={3}
        className="w-full rounded-lg bg-[color:var(--s3)] px-3 py-2 text-sn-sm text-[color:var(--t1)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
        placeholder="Type your reply"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void sendReply()}
          disabled={busy || !draft.trim() || !lessonId}
          className="rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-sm font-semibold text-white hover:bg-[color:var(--blue-h)] disabled:opacity-40"
        >
          Send reply
        </button>
        <button
          type="button"
          onClick={() => void score()}
          disabled={busy || !lessonId}
          className="rounded-lg bg-[color:var(--s3)] px-3 py-2 text-sn-sm font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s4)] disabled:opacity-40"
        >
          Score and analyze
        </button>
        <button
          type="button"
          onClick={() => void startVoice()}
          disabled={busy}
          className="rounded-lg bg-[color:var(--s3)] px-3 py-2 text-sn-sm font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s4)] disabled:opacity-40"
        >
          Start voice call
        </button>
      </div>
      {error ? <p className="text-sn-xs text-[color:var(--a)]">{error}</p> : null}
      {analysis ? (
        <div className="rounded-[12px] bg-[color:var(--s2)] px-4 py-3">
          <p className={cn('text-sn-sm font-semibold', analysis.passed ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]')}>
            Score {analysis.score}
            {analysis.passed ? ' · Pass' : ' · Needs 80% to continue'}
          </p>
          <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{analysis.feedback}</p>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            {Object.entries(analysis.scores).map(([key, value]) => (
              <div key={key} className="rounded-md bg-[color:var(--s3)] px-3 py-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">{key}</dt>
                <dd className="text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">{value}</dd>
              </div>
            ))}
          </dl>
          {analysis.violations.length ? (
            <p className="mt-2 text-sn-xs text-[color:var(--r)]">{analysis.violations.join(' · ')}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
