'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Loader2, Send, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { readBlockTutorChat } from '@/features/hatch-learning/api'

const fontApp = 'var(--font-app)'

export interface TutorChatProps {
  moduleId: string
  blockId: string
}

/**
 * Compact in-lesson Tutor: bottom-left avatar → single-turn ask panel.
 * Text only; no conversation history UI (matches backend V1).
 */
export function TutorChat({ moduleId, blockId }: TutorChatProps) {
  const panelId = useId()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [open, setOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [lastQuestion, setLastQuestion] = useState<string | null>(null)
  const [answer, setAnswer] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Reset when the learner moves to a different read block.
  useEffect(() => {
    setOpen(false)
    setQuestion('')
    setBusy(false)
    setLastQuestion(null)
    setAnswer(null)
    setError(null)
  }, [moduleId, blockId])

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 50)
      return () => window.clearTimeout(t)
    }
  }, [open])

  const submit = useCallback(async () => {
    const text = question.trim()
    if (!text || busy) return
    setBusy(true)
    setError(null)
    setAnswer(null)
    setLastQuestion(text)
    setQuestion('')

    const { data, error: err } = await readBlockTutorChat(moduleId, blockId, text)
    setBusy(false)
    if (err || !data?.answer) {
      setError(err || 'Tutor is unavailable right now.')
      return
    }
    setAnswer(data.answer)
  }, [question, busy, moduleId, blockId])

  return (
    <div
      className="pointer-events-none fixed bottom-[5.5rem] left-4 z-[90] sm:left-6"
      style={{ fontFamily: fontApp }}
    >
      <div className="pointer-events-auto flex flex-col items-start gap-2">
        <AnimatePresence>
          {open ? (
            <motion.div
              id={panelId}
              role="dialog"
              aria-label="Lesson tutor"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              className={cn(
                'mb-1 flex w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl',
                'border border-[color:var(--line2)] bg-[color:var(--s1)]',
                'shadow-[0_12px_40px_hsl(var(--foreground)/0.12)]',
              )}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[color:var(--line2)] px-3 py-2">
                <p className="text-xs font-semibold tracking-wide text-[color:var(--t2)]">
                  Tutor
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-md p-1 text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                  aria-label="Close tutor"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="max-h-56 min-h-[4.5rem] space-y-2 overflow-y-auto px-3 py-2.5 text-sm leading-relaxed text-[color:var(--t1)]">
                {!lastQuestion && !busy && !error ? (
                  <p className="text-[color:var(--t2)]">
                    Ask a question about this lesson screen.
                  </p>
                ) : null}
                {lastQuestion ? (
                  <p className="rounded-lg bg-[color:var(--s2)] px-2.5 py-1.5 text-[color:var(--t1)]">
                    {lastQuestion}
                  </p>
                ) : null}
                {busy ? (
                  <div
                    className="flex items-center gap-2 text-[color:var(--t2)]"
                    aria-live="polite"
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Thinking…
                  </div>
                ) : null}
                {error ? (
                  <p className="text-[color:var(--a)]" role="alert">
                    {error}
                  </p>
                ) : null}
                {answer && !busy ? (
                  <p className="whitespace-pre-wrap" aria-live="polite">
                    {answer}
                  </p>
                ) : null}
              </div>

              <form
                className="flex items-end gap-1.5 border-t border-[color:var(--line2)] p-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void submit()
                }}
              >
                <textarea
                  ref={inputRef}
                  rows={2}
                  value={question}
                  disabled={busy}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      void submit()
                    }
                  }}
                  placeholder="Ask about this lesson"
                  className={cn(
                    'min-h-[2.5rem] flex-1 resize-none rounded-xl border border-[color:var(--line2)]',
                    'bg-[color:var(--s2)] px-2.5 py-2 text-sm text-[color:var(--t1)]',
                    'placeholder:text-[color:var(--t2)] focus:outline-none focus:ring-1 focus:ring-[color:var(--blue)]',
                    'disabled:opacity-60',
                  )}
                />
                <button
                  type="submit"
                  disabled={busy || !question.trim()}
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                    'bg-[color:var(--blue)] text-white',
                    'disabled:opacity-40',
                  )}
                  aria-label="Send question"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-label={open ? 'Close tutor' : 'Ask the tutor about this lesson'}
          className={cn(
            'flex h-11 w-11 items-center justify-center rounded-full',
            'border border-[color:var(--line2)] bg-[color:var(--s1)]',
            'text-sm font-bold text-[color:var(--blue)]',
            'shadow-[0_6px_18px_hsl(var(--foreground)/0.1)]',
            'hover:bg-[color:var(--s2)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
          )}
        >
          T
        </button>
      </div>
    </div>
  )
}
