'use client'

/**
 * Glowing floating chat shell , presentational.
 * Branding is SalesNest / Nestor (no GPT-4 / Pro / fake toolbars).
 */
import {
  useEffect,
  useRef,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { Bot, Info, MessageCircle, Send, X } from 'lucide-react'
import { humanizeDisplayText } from '@/lib/copy/humanize'
import { cn } from '@/lib/utils'

export type GlowingChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  meta?: ReactNode
}

export type FloatingAiAssistantProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  messages: GlowingChatMessage[]
  input: string
  onInputChange: (value: string) => void
  onSend: () => void
  busy?: boolean
  error?: string | null
  maxChars?: number
  title?: string
  subtitle?: string
  placeholder?: string
  footerControls?: ReactNode
  messagesEndRef?: RefObject<HTMLDivElement>
  inputRef?: RefObject<HTMLTextAreaElement>
  onCloseReset?: () => void
  /**
   * `above-lesson-footer` — pin just above Hatch lesson ActionBar
   * (learner course / sales-rep module flow).
   */
  placement?: 'default' | 'above-lesson-footer'
}

export function FloatingAiAssistant({
  open,
  onOpenChange,
  messages,
  input,
  onInputChange,
  onSend,
  busy = false,
  error = null,
  maxChars = 2000,
  title = 'Nestor',
  subtitle = 'SalesNest Support Specialist',
  placeholder = 'Ask Nestor about your team, plan, courses…',
  footerControls,
  messagesEndRef,
  inputRef,
  onCloseReset,
  placement = 'default',
}: FloatingAiAssistantProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const charCount = input.length
  const aboveFooter = placement === 'above-lesson-footer'

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target) return
      if (panelRef.current?.contains(target)) return
      if (target.closest('.floating-ai-button')) return
      onOpenChange(false)
      onCloseReset?.()
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open, onOpenChange, onCloseReset])

  const handleInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value.slice(0, maxChars)
    onInputChange(value)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSend()
    }
  }

  const close = () => {
    onOpenChange(false)
    onCloseReset?.()
  }

  return (
    <div
      className={cn(
        'fixed right-4 sm:right-6',
        aboveFooter
          ? // Clear ActionBar (z-100, ~4.75rem) — same clearance as coach dock
            'bottom-[calc(4.75rem+0.85rem+env(safe-area-inset-bottom,0px))] z-[110]'
          : 'bottom-6 z-[70]',
      )}
      data-nestor-placement={placement}
    >
      <button
        type="button"
        className={cn(
          'floating-ai-button relative flex h-14 w-14 items-center justify-center rounded-full transition-all duration-500',
          open ? 'is-open scale-95 rotate-90' : 'scale-100 rotate-0',
        )}
        onClick={() => {
          if (open) {
            close()
          } else {
            onOpenChange(true)
          }
        }}
        aria-label={open ? 'Close Nestor' : 'Open Nestor'}
        style={{
          background:
            'linear-gradient(135deg, color-mix(in oklab, var(--blue) 92%, white) 0%, var(--blue-p) 100%)',
          boxShadow:
            '0 0 18px color-mix(in oklab, var(--blue) 45%, transparent), 0 8px 24px rgba(15, 23, 40, 0.22)',
          border: '2px solid rgba(255, 255, 255, 0.35)',
        }}
      >
        <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/30 to-transparent opacity-50" />
        <div className="relative z-10 text-white">
          {open ? <X className="size-6" /> : <Bot className="size-7" />}
        </div>
        {!open ? (
          <span
            className="absolute inset-0 animate-ping rounded-full bg-[color:var(--blue)] opacity-20"
            aria-hidden
          />
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={`${title} support`}
          className={cn(
<<<<<<< HEAD
            'absolute bottom-[4.5rem] right-0 flex h-[min(560px,calc(100dvh-7rem))] w-[min(400px,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl',
            // Light: crisp white card with real depth. Dark: elevated glass slab.
            'border border-[color:var(--line2)] bg-[color:var(--s1)]',
            'shadow-[0_12px_40px_rgba(15,23,40,0.14),0_2px_8px_rgba(15,23,40,0.06)]',
            'dark:border-white/10 dark:bg-[color:var(--s2)] dark:shadow-2xl dark:backdrop-blur-xl',
=======
            'absolute right-0 flex w-[min(400px,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl',
            aboveFooter
              ? 'bottom-[4.75rem] h-[min(520px,calc(100dvh-11rem))]'
              : 'bottom-[4.5rem] h-[min(560px,calc(100dvh-7rem))]',
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
          )}
          style={{
            animation: 'nestor-pop-in 0.28s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards',
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s1)] px-4 pb-3.5 pt-4 dark:bg-transparent">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)] text-white shadow-sm shadow-[color:var(--blue)]/25">
                <MessageCircle className="size-[18px]" aria-hidden />
                <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-[color:var(--s1)] bg-emerald-500" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">
                    {title}
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
                    <span className="size-1.5 animate-pulse rounded-full bg-emerald-500 dark:bg-emerald-400" />
                    Online
                  </span>
                </div>
                <p className="truncate text-[12px] text-[color:var(--t3)]">{subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              className="shrink-0 rounded-lg p-1.5 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Messages , soft canvas so white bubbles read clearly in light mode */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[color:var(--bg)] px-4 py-4 dark:bg-transparent">
            {messages.map((m) => (
              <div
                key={m.id}
                className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}
              >
                <div
                  className={cn(
                    'max-w-[88%] px-3.5 py-2.5 text-[13px] leading-relaxed',
                    m.role === 'user'
                      ? 'rounded-2xl rounded-br-md bg-[color:var(--blue)] text-white shadow-sm'
                      : cn(
                          'rounded-2xl rounded-bl-md border bg-[color:var(--s1)] text-[color:var(--t1)]',
                          'border-[color:var(--line2)] shadow-[0_1px_2px_rgba(15,23,40,0.04)]',
                          'dark:border-[color:var(--line)] dark:bg-[color:var(--s4)] dark:shadow-sm',
                        ),
                  )}
                >
                  <p className="whitespace-pre-wrap">{humanizeDisplayText(m.content)}</p>
                  {m.meta ? <div className="mt-2">{m.meta}</div> : null}
                </div>
              </div>
            ))}
            {busy ? (
              <div className="flex justify-start" aria-live="polite" aria-label="Nestor is typing">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 shadow-sm dark:border-[color:var(--line)] dark:bg-[color:var(--s4)]">
                  <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t3)] [animation-delay:0ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t3)] [animation-delay:150ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t3)] [animation-delay:300ms]" />
                </div>
              </div>
            ) : null}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <div className="border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-4 pb-4 pt-3 dark:bg-[color:var(--s1)]/80 dark:backdrop-blur-sm">
            {footerControls ? <div className="mb-2.5">{footerControls}</div> : null}
            {error ? <p className="mb-2 text-[11px] text-destructive">{error}</p> : null}

            <div className="relative overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[inset_0_1px_2px_rgba(15,23,40,0.03)] focus-within:border-[color:var(--bb)] focus-within:ring-2 focus-within:ring-[color:var(--bt)] dark:bg-[color:var(--s3)] dark:shadow-none">
              <textarea
                ref={inputRef}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                rows={3}
                className="w-full resize-none border-none bg-transparent px-3.5 py-3 text-[13px] leading-relaxed text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
                placeholder={placeholder}
                style={{ scrollbarWidth: 'none' }}
              />
              <div className="flex items-center justify-between gap-3 px-3 pb-3">
                <div className="flex items-center gap-1.5 text-[10px] text-[color:var(--t3)]">
                  <Info className="size-3 shrink-0" aria-hidden />
                  <span>
                    <kbd className="rounded border border-[color:var(--line2)] bg-[color:var(--s4)] px-1 py-0.5 font-mono text-[10px] text-[color:var(--t2)]">
                      Enter
                    </kbd>{' '}
                    send · Shift+Enter new line
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] tabular-nums text-[color:var(--t3)]">
                    {charCount}/{maxChars}
                  </span>
                  <button
                    type="button"
                    onClick={onSend}
                    disabled={busy || !input.trim()}
                    className="group relative flex size-9 items-center justify-center rounded-lg bg-[color:var(--blue)] text-white transition-all hover:bg-[color:var(--blue-h)] disabled:opacity-40 disabled:hover:bg-[color:var(--blue)]"
                    aria-label="Send"
                    style={{
                      boxShadow: '0 4px 12px color-mix(in oklab, var(--blue) 35%, transparent)',
                    }}
                  >
                    <Send className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <style>{`
        @keyframes nestor-pop-in {
          0% { opacity: 0; transform: scale(0.88) translateY(16px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        .floating-ai-button:not(.is-open):hover {
          transform: scale(1.08);
          box-shadow: 0 0 28px color-mix(in oklab, var(--blue) 55%, transparent), 0 10px 28px rgba(15, 23, 40, 0.28);
        }
      `}</style>
    </div>
  )
}

export default FloatingAiAssistant
