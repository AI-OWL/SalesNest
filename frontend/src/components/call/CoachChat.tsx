'use client'

import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MessageSquare, Send, Loader2, Volume2, ChevronRight } from 'lucide-react'
import { authFetch, authSSE } from '@/lib/api/authFetch'

// ─── Types ────────────────────────────────────────────────────────────────────
interface Message {
  role: 'user' | 'assistant'
  content: string
  timestamp?: string
}

const QUICK_PROMPTS = [
  "What did I do well?",
  "What was my biggest mistake?",
  "How do I handle that objection?",
  "What would a top performer do differently?",
]

// ─── Typing indicator ─────────────────────────────────────────────────────────
function TypingIndicator() {
  return (
    <div className="flex gap-1 items-center px-1 py-0.5">
      {[0, 1, 2].map(i => (
        <motion.div
          key={i}
          className="w-2 h-2 rounded-full bg-primary"
          animate={{ scale: [1, 1.4, 1], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 0.8, delay: i * 0.2, repeat: Infinity }}
        />
      ))}
    </div>
  )
}

// ─── Message bubble ───────────────────────────────────────────────────────────
function MessageBubble({ msg, onSpeak }: { msg: Message; onSpeak?: (text: string) => void }) {
  const isCoach = msg.role === 'assistant'
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`flex ${isCoach ? 'justify-start' : 'justify-end'} gap-2`}
    >
      {isCoach && (
        <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-xs font-bold"
             style={{ background: 'var(--sn-red-soft)', color: 'var(--sn-red)' }}>
          AI
        </div>
      )}
      <div
        className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm relative group"
        style={{
          background: isCoach ? 'var(--sn-bg-elevated)' : 'var(--sn-red)',
          color: isCoach ? 'var(--sn-text-1)' : '#fff',
          borderBottomLeftRadius: isCoach ? 4 : undefined,
          borderBottomRightRadius: !isCoach ? 4 : undefined,
        }}
      >
        <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>
        {isCoach && onSpeak && (
          <button
            onClick={() => onSpeak(msg.content)}
            className="absolute -bottom-5 right-2 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-foreground"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </motion.div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
interface Props {
  callId: string
  compact?: boolean
}

export function CoachChat({ callId, compact = false }: Props) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [initialized, setInitialized] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Initialize coach session
  useEffect(() => {
    if (!callId || initialized) return
    authFetch<{ messages: Message[] }>(`/api/coach/${callId}/start`, { method: 'POST' })
      .then(r => {
        setMessages(r.data?.messages || [])
        setInitialized(true)
      })
      .catch(() => {
        setError('Could not connect to coach.')
        setInitialized(true)
      })
  }, [callId, initialized])

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, streaming])

  const sendMessage = async (text: string = input) => {
    if (!text.trim() || streaming) return
    const userMsg: Message = { role: 'user', content: text.trim() }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setStreaming(true)
    setError(null)

    // Placeholder for streaming assistant message
    let accum = ''
    setMessages(prev => [...prev, { role: 'assistant', content: '' }])

    try {
      await authSSE(`/api/coach/${callId}/chat`, {
        method: 'POST',
        body: { message: text.trim() },
        onMessage: (event) => {
          const payload = event as { delta?: string; done?: boolean; error?: string }
          if (payload.delta) {
            accum += payload.delta
            setMessages(prev => {
              const next = [...prev]
              next[next.length - 1] = { role: 'assistant', content: accum }
              return next
            })
          }
          if (payload.error) {
            setError(payload.error)
          }
        },
        onComplete: () => {
          setStreaming(false)
          inputRef.current?.focus()
        },
        onError: (err) => {
          setError(err)
          setMessages(prev => prev.slice(0, -1))
          setStreaming(false)
          inputRef.current?.focus()
        },
      })
    } catch {
      setError('Connection lost. Try again.')
      setMessages(prev => prev.slice(0, -1))
      setStreaming(false)
      inputRef.current?.focus()
    }
  }

  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const utt = new SpeechSynthesisUtterance(text)
      utt.rate = 0.9
      window.speechSynthesis.speak(utt)
    }
  }

  return (
    <div
      className={`flex flex-col rounded-2xl border overflow-hidden ${compact ? 'h-[400px]' : 'h-[600px]'}`}
      style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b shrink-0" style={{ borderColor: 'var(--sn-border)' }}>
        <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: 'var(--sn-red-soft)' }}>
          <MessageSquare className="w-3.5 h-3.5 text-primary" />
        </div>
        <span className="font-semibold text-sm text-foreground">Coach Debrief</span>
        {streaming && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground ml-auto" />}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 min-h-0">
        {!initialized && (
          <div className="flex justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {initialized && messages.length === 0 && (
          <div className="text-center py-8 text-sm text-muted-foreground">
            Your coach is ready. Ask anything about your call.
          </div>
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg, i) => (
            <MessageBubble key={i} msg={msg} onSpeak={msg.role === 'assistant' ? speakText : undefined} />
          ))}
        </AnimatePresence>

        {streaming && messages[messages.length - 1]?.content === '' && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-4 py-2.5" style={{ background: 'var(--sn-bg-elevated)' }}>
              <TypingIndicator />
            </div>
          </div>
        )}

        {error && (
          <p className="text-xs text-red-400 text-center">{error}</p>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick prompts (shown when no messages yet) */}
      {initialized && messages.filter(m => m.role === 'user').length === 0 && (
        <div className="px-4 pb-2 flex flex-wrap gap-1.5 shrink-0">
          {QUICK_PROMPTS.map(p => (
            <button
              key={p}
              onClick={() => sendMessage(p)}
              className="flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full border transition-all hover:border-primary/50 hover:text-foreground"
              style={{ borderColor: 'var(--sn-border-md)', color: 'var(--sn-text-2)' }}
            >
              {p}
              <ChevronRight className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div className="px-3 pb-3 shrink-0">
        <form
          onSubmit={e => { e.preventDefault(); sendMessage() }}
          className="flex items-center gap-2 rounded-xl px-3 py-2 border"
          style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border-md)' }}
        >
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="Ask your coach..."
            disabled={streaming || !initialized}
            className="flex-1 bg-transparent outline-none text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!input.trim() || streaming}
            className="w-7 h-7 rounded-lg flex items-center justify-center transition-all disabled:opacity-40"
            style={{ background: 'var(--sn-red)' }}
          >
            <Send className="w-3.5 h-3.5 text-white" />
          </button>
        </form>
      </div>
    </div>
  )
}
