'use client'

/**
 * Glowing floating chat shell — presentational.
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
  /** Lift the FAB above a fixed lesson footer (Continue bar). */
  clearBottomFooter?: boolean
  /** Course lessons: dock on the left so the tutor can sit on the right. */
  dockSide?: 'left' | 'right'
  /** Smaller FAB on dense dashboard pages so it does not cover cards. */
  fabCompact?: boolean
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
  clearBottomFooter = false,
  dockSide = 'right',
  fabCompact = false,
}: FloatingAiAssistantProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const charCount = input.length
  const aboveFooter = clearBottomFooter
  const dockLeft = dockSide === 'left'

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
        'fixed z-[60]',
        dockLeft ? 'left-6' : 'right-6',
        /* Sit above lesson ActionBar (~4.25rem) so Continue stays clickable */
        clearBottomFooter ? 'bottom-[5.25rem] sm:bottom-[5.5rem]' : fabCompact ? 'bottom-24' : 'bottom-6',
      )}
    >
      <button
        type="button"
        className={cn(
          'floating-ai-button relative flex items-center justify-center rounded-full transition-all duration-500',
          fabCompact ? 'h-11 w-11' : 'h-14 w-14',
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
            '0 0 18px color-mix(in oklab, var(--blue) 55%, transparent), 0 8px 28px rgba(0,0,0,0.35)',
          border: '2px solid rgba(255, 255, 255, 0.22)',
        }}
      >
        <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/25 to-transparent opacity-40" />
        <div className="relative z-10 text-white">
          {open ? <X className={fabCompact ? 'size-5' : 'size-6'} /> : <Bot className={fabCompact ? 'size-5' : 'size-7'} />}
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
            dockLeft
              ? 'absolute left-0 flex w-[min(400px,calc(100vw-2rem))] origin-bottom-left flex-col overflow-hidden rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl'
              : 'absolute right-0 flex w-[min(400px,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-3xl border border-white/10 shadow-2xl backdrop-blur-xl',
            aboveFooter
              ? 'bottom-[4.75rem] h-[min(520px,calc(100dvh-11rem))]'
              : 'bottom-[4.5rem] h-[min(560px,calc(100dvh-7rem))]',
          )}
          style={{
            animation: 'nestor-pop-in 0.28s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards',
            background:
              'linear-gradient(160deg, color-mix(in oklab, var(--s2) 92%, var(--blue) 8%) 0%, var(--s1) 100%)',
          }}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[color:var(--line2)] px-5 pb-3 pt-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]/20">
                <MessageCircle className="size-4 text-[color:var(--blue)]" aria-hidden />
                <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-[color:var(--s1)] bg-emerald-400" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">
                    {title}
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-sn-xs font-medium text-emerald-400">
                    <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
                    Online
                  </span>
                </div>
                <p className="truncate text-sn-xs text-[color:var(--t2)]">{subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={close}
              className="shrink-0 rounded-full p-1.5 text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}
              >
                <div
                  className={cn(
                    'max-w-[88%] px-3.5 py-2.5 text-sn-sm leading-relaxed',
                    m.role === 'user'
                      ? 'rounded-2xl rounded-br-md bg-[color:var(--blue)] text-white shadow-sm'
                      : 'rounded-2xl rounded-bl-md border border-[color:var(--line)] bg-[color:var(--s4)] text-[color:var(--t1)] shadow-sm',
                  )}
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.meta ? <div className="mt-2">{m.meta}</div> : null}
                </div>
              </div>
            ))}
            {busy ? (
              <div className="flex justify-start" aria-live="polite" aria-label="Nestor is typing">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-[color:var(--line)] bg-[color:var(--s4)] px-4 py-3 shadow-sm">
                  <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t2)] [animation-delay:0ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t2)] [animation-delay:150ms]" />
                  <span className="size-1.5 animate-bounce rounded-full bg-[color:var(--t2)] [animation-delay:300ms]" />
                </div>
              </div>
            ) : null}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <div className="border-t border-[color:var(--line2)] bg-[color:var(--s1)]/80 px-4 pb-4 pt-3 backdrop-blur-sm">
            {footerControls ? <div className="mb-2">{footerControls}</div> : null}
            {error ? <p className="mb-2 text-sn-xs text-destructive">{error}</p> : null}

            <div className="relative overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
              <textarea
                ref={inputRef}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                rows={3}
                className="w-full resize-none border-none bg-transparent px-4 py-3 text-sn-sm leading-relaxed text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t2)]"
                placeholder={placeholder}
                style={{ scrollbarWidth: 'none' }}
              />
              <div className="flex items-center justify-between gap-3 px-3 pb-3">
                <div className="flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
                  <Info className="size-3 shrink-0" aria-hidden />
                  <span>
                    <kbd className="rounded border border-[color:var(--line2)] bg-[color:var(--s2)] px-1 py-0.5 font-mono text-sn-xs">
                      Enter
                    </kbd>{' '}
                    send · Shift+Enter new line
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">
                    {charCount}/{maxChars}
                  </span>
                  <button
                    type="button"
                    onClick={onSend}
                    disabled={busy || !input.trim()}
                    className="group relative flex size-10 items-center justify-center rounded-xl bg-[color:var(--blue)] text-white shadow-lg transition-all hover:scale-105 hover:bg-[color:var(--blue-h)] disabled:opacity-40 disabled:hover:scale-100"
                    aria-label="Send"
                    style={{
                      boxShadow: '0 8px 20px color-mix(in oklab, var(--blue) 40%, transparent)',
                    }}
                  >
                    <Send className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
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
          box-shadow: 0 0 28px color-mix(in oklab, var(--blue) 70%, transparent), 0 10px 32px rgba(0,0,0,0.4);
        }
      `}</style>
    </div>
  )
}

export default FloatingAiAssistant
