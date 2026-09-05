'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUp, Check, Loader2, X } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { postProfileStrengthStep } from '@/lib/api/companyDna'
import { companyDnaQueryKeys } from '@/lib/companyDnaQuery'
import { buildProfileStrengthGaps } from '@/lib/profileStrength/buildProfileStrengthGaps'
import type {
  CompanyDnaWire,
  ProfileStrengthDimension,
  ProfileStrengthStepMessageWire,
  ProfileStrengthStepResponseWire,
} from '@/types/companyDna'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { cn } from '@/lib/utils'

export type ProfileStrengthGuidedModalProps = {
  open: boolean
  dna: CompanyDnaWire
  focusDimension?: ProfileStrengthDimension | null
  onClose: () => void
  onUpdated?: (next: CompanyDnaWire, summary: string) => void
}

type ChatLine = { id: string; role: 'user' | 'assistant'; content: string }

export function ProfileStrengthGuidedModal({
  open,
  dna,
  focusDimension,
  onClose,
  onUpdated,
}: ProfileStrengthGuidedModalProps) {
  const qc = useQueryClient()
  const [mounted, setMounted] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ProfileStrengthStepMessageWire[]>([])
  const [chatLines, setChatLines] = useState<ChatLine[]>([])
  const [current, setCurrent] = useState<ProfileStrengthStepResponseWire | null>(null)
  const [overall, setOverall] = useState(() => dna.health_scores?.overall ?? 0)
  const [remaining, setRemaining] = useState(() => buildProfileStrengthGaps(dna).remaining)
  const [lastSaved, setLastSaved] = useState<string | null>(null)
  const booted = useRef(false)
  const sessionKeyRef = useRef<string | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  const handleClose = useCallback(() => {
    if (loading) return
    setIsClosing(true)
    window.setTimeout(() => {
      setIsClosing(false)
      onClose()
    }, 280)
  }, [loading, onClose])

  // Reset conversation only when the modal opens or focus changes — not when DNA
  // refreshes after a successful save (that was wiping the follow-up question).
  useEffect(() => {
    if (!open) {
      booted.current = false
      sessionKeyRef.current = null
      return
    }
    const sessionKey = `${focusDimension ?? 'any'}`
    if (sessionKeyRef.current === sessionKey) return
    sessionKeyRef.current = sessionKey
    booted.current = false
    setError(null)
    setInput('')
    setMessages([])
    setChatLines([])
    setCurrent(null)
    setLastSaved(null)
    const g = buildProfileStrengthGaps(dna)
    setOverall(g.overall)
    setRemaining(g.remaining)
  }, [open, focusDimension, dna])

  // Keep the strength meter in sync when DNA updates mid-session without clearing Q&A.
  useEffect(() => {
    if (!open || !booted.current) return
    const g = buildProfileStrengthGaps(dna)
    setOverall(g.overall)
    setRemaining(g.remaining)
  }, [open, dna])

  const runStep = useCallback(
    async (nextMessages: ProfileStrengthStepMessageWire[]) => {
      setLoading(true)
      setError(null)
      try {
        const userTurns = nextMessages.filter((m) => m.role === 'user').length
        // Pin focus only for the opening question. After the first answer, omit it so
        // the server advances to the next weakest gap instead of looping one topic.
        const r = await postProfileStrengthStep({
          messages: nextMessages,
          focus_dimension: userTurns === 0 ? (focusDimension ?? undefined) : undefined,
        })
        if (r.error || !r.data) throw new Error(r.error || 'Could not reach the coach')

        const data = r.data
        setCurrent(data)
        setOverall(data.overall)
        setRemaining(data.remaining)

        const hadUserTurn = userTurns > 0
        const assistantText =
          data.assistant_message?.trim() ||
          data.applied_summary?.trim() ||
          (data.complete && hadUserTurn ? 'Saved — that covers this round.' : '')
        if (hadUserTurn && assistantText) {
          setChatLines((prev) => [
            ...prev,
            { id: `a-${Date.now()}`, role: 'assistant', content: assistantText },
          ])
          setMessages((prev) => [
            ...prev,
            { role: 'assistant', content: assistantText },
          ])
        }

        if (data.company_dna) {
          qc.setQueryData(companyDnaQueryKeys.workspace, data.company_dna)
          const summary = data.applied_summary?.trim() || (hadUserTurn ? 'Saved to your profile' : '')
          if (summary) {
            setLastSaved(summary)
            onUpdated?.(data.company_dna, summary)
          }
        }

        if (data.complete) {
          window.setTimeout(() => handleClose(), 1200)
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong')
      } finally {
        setLoading(false)
      }
    },
    [qc, onUpdated, handleClose, focusDimension],
  )

  useEffect(() => {
    if (!open || booted.current || remaining <= 0) return
    booted.current = true
    void runStep([])
  }, [open, remaining, runStep])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) handleClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, loading, handleClose])

  const submitAnswer = useCallback(async () => {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    setChatLines((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: text }])
    const nextMessages: ProfileStrengthStepMessageWire[] = [
      ...messages,
      { role: 'user', content: text },
    ]
    setMessages(nextMessages)
    await runStep(nextMessages)
  }, [input, loading, messages, runStep])

  const pickChip = useCallback(
    (chip: string) => {
      if (!chip.trim() || loading) return
      setInput('')
      setChatLines((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', content: chip }])
      const nextMessages: ProfileStrengthStepMessageWire[] = [
        ...messages,
        { role: 'user', content: chip },
      ]
      setMessages(nextMessages)
      void runStep(nextMessages)
    },
    [loading, messages, runStep],
  )

  if (!open || !mounted) return null

  const progressPct = Math.min(100, Math.max(0, overall))

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4',
        isClosing ? 'pointer-events-none' : '',
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-strength-guided-title"
    >
      <button
        type="button"
        className={cn(
          'absolute inset-0 bg-black/55 backdrop-blur-[2px] transition-opacity duration-300',
          isClosing ? 'opacity-0' : 'opacity-100',
        )}
        aria-label="Close"
        onClick={handleClose}
      />

      <div
        className={cn(
          'relative flex max-h-[min(92vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-2xl transition-all duration-300 sm:rounded-2xl',
          isClosing ? 'translate-y-4 opacity-0 sm:scale-95' : 'translate-y-0 opacity-100 sm:scale-100',
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
          <div className="min-w-0">
            <h2 id="profile-strength-guided-title" className="text-[15px] font-semibold text-[color:var(--t1)]">
              Quick questions
            </h2>
            <p className={cn('mt-1 text-[12px]', DNA_CARD_MUTED)}>
              Short answers — we save them to your profile automatically.
            </p>
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px] tabular-nums">
                <span className={DNA_CARD_MUTED}>Profile strength</span>
                <span className="font-semibold text-[color:var(--t1)]">
                  {progressPct}%
                  {remaining > 0 ? (
                    <span className={cn('ml-1 font-normal', DNA_CARD_MUTED)}>({remaining}% to go)</span>
                  ) : null}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
                <div
                  className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="rounded-lg p-1.5 text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            aria-label="Close dialog"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {lastSaved ? (
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5">
              <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden />
              <p className="text-[12px] leading-snug text-emerald-100/90">{lastSaved}</p>
            </div>
          ) : null}

          {remaining <= 0 && !loading ? (
            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-6 text-center">
              <p className="text-[14px] font-semibold text-[color:var(--t1)]">Profile strength is at 100%</p>
              <p className={cn('mt-1 text-[12px]', DNA_CARD_MUTED)}>Nothing left to fill in this session.</p>
            </div>
          ) : null}

          {chatLines.length > 0 ? (
            <ul className="mb-4 space-y-2">
              {chatLines.map((line) => (
                <li
                  key={line.id}
                  className={cn(
                    'max-w-[92%] rounded-xl px-3 py-2 text-[12px] leading-snug',
                    line.role === 'user'
                      ? 'ml-auto bg-[color:var(--blue)] text-white'
                      : 'bg-[color:var(--s3)] text-[color:var(--t1)]',
                  )}
                >
                  {line.content}
                </li>
              ))}
            </ul>
          ) : null}

          {current && !current.complete ? (
            <div className="rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line))] bg-[color:color-mix(in_oklab,var(--blue)_5%,var(--s2))] px-4 py-4">
              {current.headline ? (
                <p className="text-[14px] font-semibold text-[color:var(--t1)]">{current.headline}</p>
              ) : null}
              {current.subline ? (
                <p className={cn('mt-1 text-[12px] leading-snug', DNA_CARD_MUTED)}>{current.subline}</p>
              ) : null}
              {current.question ? (
                <p className={cn('mt-2 text-[12px] font-medium text-[color:var(--t1)]')}>{current.question}</p>
              ) : null}
              {current.suggested_replies.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {current.suggested_replies.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => pickChip(chip)}
                      className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1 text-[11px] font-medium text-[color:var(--t1)] hover:border-[color:var(--blue)] hover:text-[color:var(--blue)]"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {loading ? (
            <div className="mt-4 flex items-center gap-2 text-[12px] text-[color:var(--t2)]">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Thinking…
            </div>
          ) : null}

          {error ? (
            <p className="mt-3 text-[12px] text-red-400" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        {remaining > 0 && !current?.complete ? (
          <footer className="shrink-0 border-t border-[color:var(--line2)] px-5 py-4">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void submitAnswer()
                  }
                }}
                rows={2}
                placeholder={current?.placeholder || 'Type your answer…'}
                disabled={loading}
                className="min-h-[44px] flex-1 resize-none rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => void submitAnswer()}
                disabled={loading || !input.trim()}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--blue)] text-white hover:opacity-90 disabled:opacity-40"
                aria-label="Send answer"
              >
                <ArrowUp className="size-4" />
              </button>
            </div>
          </footer>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
