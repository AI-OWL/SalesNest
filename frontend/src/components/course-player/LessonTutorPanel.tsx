'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  BadgeDollarSign,
  ChevronRight,
  Fuel,
  GitCompare,
  MessageCircleQuestion,
  Monitor,
  PanelRightClose,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import type { PlayerModule, PlayerStep } from '@/lib/course-schema'
import { cn } from '@/lib/utils'

type TutorMessage = { role: 'user' | 'assistant'; content: string }

type TutorResponse = {
  source: string
  answer: string
  followUps: string[]
  grounded: boolean
}

export const TUTOR_MIN_WIDTH = 280
export const TUTOR_MAX_WIDTH = 520
export const TUTOR_DEFAULT_WIDTH = 340

function lessonFacts(mod: PlayerModule, step: PlayerStep): string[] {
  const objectionFacts =
    step.index === 3
      ? []
      : (step.talkObjections || []).slice(0, 6).map((item) => `${item.question} ${item.sayThis}`)
  const facts = [
    `Module: ${mod.title}`,
    `Objective: ${mod.objective}`,
    `Step: ${step.label}`,
    step.heading,
    step.summary,
    step.talkTrack || '',
    step.roleplay ? `Role play: ${step.roleplay.title}. ${step.roleplay.goal}` : '',
    ...(step.highlights || []).map((card) => [card.title, card.then, card.now, card.body, card.appliesTo].filter(Boolean).join(' — ')),
    ...objectionFacts,
  ]
  return facts.map((item) => item.trim()).filter(Boolean).slice(0, 40)
}

function starterFromLesson(mod: PlayerModule, step: PlayerStep): string[] {
  if (step.index === 3) {
    return [
      `Which ${mod.title} fact should I review before the knowledge check?`,
      'What VIN detail should I confirm before I quote a spec?',
      `How do I explain ${mod.title} without inventing a number?`,
    ]
  }
  const fromHighlights = (step.highlights || []).slice(0, 2).map((card) => `What should I remember about ${card.title}?`)
  const fromTalk = step.talkTrack ? ['How should I say this on the lot?'] : []
  return [...fromHighlights, ...fromTalk, `What must I confirm on this VIN for ${mod.title}?`].slice(0, 3)
}

function questionMeta(text: string) {
  const q = text.toLowerCase()
  if (/vin|sticker|confirm|invent/.test(q)) {
    return { Icon: ShieldCheck, tone: 'bg-[color:var(--at)] text-[color:var(--a)]' }
  }
  if (/mpg|hybrid|engine|turbo|powertrain|fuel/.test(q)) {
    return { Icon: Fuel, tone: 'bg-[color:var(--gt)] text-[color:var(--g)]' }
  }
  if (/screen|carplay|android|wireless|tech/.test(q)) {
    return { Icon: Monitor, tone: 'bg-[color:var(--bt)] text-[color:var(--blue)]' }
  }
  if (/price|msrp|payment|emi/.test(q)) {
    return { Icon: BadgeDollarSign, tone: 'bg-[color:var(--bt)] text-[color:var(--blue)]' }
  }
  if (/year|changed|versus|vs\.|2025/.test(q)) {
    return { Icon: GitCompare, tone: 'bg-[color:var(--bt)] text-[color:var(--blue)]' }
  }
  return { Icon: MessageCircleQuestion, tone: 'bg-[color:var(--bt)] text-[color:var(--blue)]' }
}

function QuestionRow({
  text,
  disabled,
  onAsk,
}: {
  text: string
  disabled: boolean
  onAsk: (text: string) => void
}) {
  const { Icon, tone } = questionMeta(text)
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onAsk(text)}
      className="flex w-full items-start gap-2.5 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2.5 text-left hover:bg-[color:var(--s4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 disabled:opacity-50"
    >
      <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md', tone)}>
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1 text-sn-sm font-medium leading-snug text-[color:var(--t1)]">{text}</span>
      <ChevronRight className="mt-1 size-3.5 shrink-0 text-[color:var(--t3)]" />
    </button>
  )
}

export function LessonTutorPanel({
  courseId,
  module,
  step,
  collapsed,
  width,
  onToggle,
  onResize,
}: {
  courseId: string
  module: PlayerModule
  step: PlayerStep
  collapsed: boolean
  width: number
  onToggle: () => void
  onResize: (width: number) => void
}) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [messages, setMessages] = useState<TutorMessage[]>([])
  const [followUps, setFollowUps] = useState<string[]>(() => starterFromLesson(module, step))
  const endRef = useRef<HTMLDivElement | null>(null)
  const askId = useRef(0)
  const facts = useMemo(() => lessonFacts(module, step), [module, step])

  useEffect(() => {
    const request = ++askId.current
    setMessages([])
    setDraft('')
    setError(null)
    setBusy(false)
    setFollowUps(starterFromLesson(module, step))
    void authFetch<TutorResponse>(`/api/courses/${encodeURIComponent(courseId)}/tutor`, {
      method: 'POST',
      timeoutMs: 20_000,
      body: JSON.stringify({
        moduleIndex: module.index,
        stepIndex: step.index,
        question: '',
        history: [],
        lessonFacts: facts,
      }),
    }).then((res) => {
      if (request !== askId.current) return
      if (res.data?.followUps?.length) setFollowUps(res.data.followUps.slice(0, 3))
    })
  }, [courseId, facts, module, step])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, followUps, busy])

  async function ask(question: string) {
    const text = question.trim()
    if (!text || busy) return
    const request = ++askId.current
    const nextHistory = [...messages, { role: 'user' as const, content: text }]
    setMessages(nextHistory)
    setDraft('')
    setBusy(true)
    setError(null)
    const res = await authFetch<TutorResponse>(`/api/courses/${encodeURIComponent(courseId)}/tutor`, {
      method: 'POST',
      timeoutMs: 60_000,
      body: JSON.stringify({
        moduleIndex: module.index,
        stepIndex: step.index,
        question: text,
        history: messages,
        lessonFacts: facts,
      }),
    })
    if (request !== askId.current) return
    setBusy(false)
    if (res.error || !res.data?.answer || res.data.grounded === false) {
      setError(res.error || 'The tutor could not answer from this lesson. Try again.')
      return
    }
    setMessages([...nextHistory, { role: 'assistant', content: res.data.answer }])
    setFollowUps((res.data.followUps || []).slice(0, 3))
  }

  function startResize(event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    const onMove = (moveEvent: PointerEvent) => {
      const next = Math.min(TUTOR_MAX_WIDTH, Math.max(TUTOR_MIN_WIDTH, startWidth + (startX - moveEvent.clientX)))
      onResize(next)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  if (collapsed) {
    return (
      <aside className="flex h-full w-12 shrink-0 flex-col items-center border-l border-[color:var(--line2)] bg-[color:var(--s1)] py-3">
        <button
          type="button"
          onClick={onToggle}
          className="flex size-8 items-center justify-center rounded-md text-[color:var(--blue)] hover:bg-[color:var(--bt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          aria-label="Open lesson tutor"
          aria-expanded={false}
        >
          <MessageCircleQuestion className="size-4" />
        </button>
      </aside>
    )
  }

  return (
    <aside
      className="relative flex h-full w-full flex-col border-l border-[color:var(--line2)] bg-[color:var(--s1)]"
      style={{ width }}
    >
      <button
        type="button"
        aria-label="Resize lesson tutor"
        onPointerDown={startResize}
        className="absolute inset-y-0 left-0 z-10 hidden w-2 cursor-col-resize lg:block"
      />
      <div className="flex items-center justify-between gap-3 border-b border-[color:var(--line2)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[color:var(--bt)] text-[color:var(--blue)]">
            <MessageCircleQuestion className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Lesson tutor</p>
            <p className="truncate text-sn-xs text-[color:var(--t3)]">
              {module.title} · {step.label}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-[color:var(--t3)] hover:bg-[color:var(--s3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          aria-label="Collapse lesson tutor"
          aria-expanded={true}
        >
          <PanelRightClose className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 ? (
          <div className="rounded-[12px] bg-[color:var(--s3)] px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-sn-xs font-semibold text-[color:var(--g)]">
              <ShieldCheck className="size-3.5" />
              Verified facts only
            </p>
            <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Ask anything from this lesson. Answers stay on the course sources.
            </p>
          </div>
        ) : null}
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={cn('flex', message.role === 'user' ? 'justify-end' : 'justify-start')}
          >
            <div
              className={cn(
                'max-w-[92%] rounded-[12px] px-3 py-2 text-sn-sm leading-relaxed',
                message.role === 'user'
                  ? 'bg-[color:var(--bt)] text-[color:var(--t1)]'
                  : 'border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)]',
              )}
            >
              <p
                className={cn(
                  'mb-1 text-[11px] font-semibold uppercase tracking-wide',
                  message.role === 'user' ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
                )}
              >
                {message.role === 'user' ? 'You' : 'Lesson tutor'}
              </p>
              {message.content}
            </div>
          </div>
        ))}
        {busy ? (
          <p className="flex items-center gap-1.5 text-sn-xs text-[color:var(--t3)]">
            <ShieldCheck className="size-3.5" />
            Checking the lesson facts…
          </p>
        ) : null}
        {followUps.length ? (
          <div>
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {messages.length ? 'You might also ask' : 'Suggested questions'}
            </p>
            <div className="mt-2 space-y-2">
              {followUps.map((item) => (
                <QuestionRow key={item} text={item} disabled={busy} onAsk={(text) => void ask(text)} />
              ))}
            </div>
          </div>
        ) : null}
        {error ? <p className="text-sn-xs text-[color:var(--a)]">{error}</p> : null}
        <div ref={endRef} />
      </div>

      <form
        className="border-t border-[color:var(--line2)] px-3 py-3"
        onSubmit={(event) => {
          event.preventDefault()
          void ask(draft)
        }}
      >
        <label className="sr-only" htmlFor="lesson-tutor-input">
          Ask about this lesson
        </label>
        <div className="flex items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5">
          <MessageCircleQuestion className="size-3.5 shrink-0 text-[color:var(--t3)]" />
          <input
            id="lesson-tutor-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={500}
            placeholder="Ask about this lesson"
            className="h-9 min-w-0 flex-1 bg-transparent text-sn-sm text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="flex size-8 items-center justify-center rounded-full bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 disabled:opacity-40"
            aria-label="Send question"
          >
            <Send className="size-3.5" />
          </button>
        </div>
      </form>
    </aside>
  )
}
