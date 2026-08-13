'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { FloatingAiAssistant } from '@/components/ui/glowing-ai-chat-assistant'
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive'
import { useAuthStore } from '@/store/authStore'
import {
  postSupportChat,
  type SupportChatResponse,
  type SupportPriority,
} from '@/features/support-agent/api'

type Bubble = {
  id: string
  role: 'user' | 'assistant'
  content: string
  ticket?: SupportChatResponse['ticket']
}

const NESTOR_WELCOME =
  "Ready to close more deals? I'm Nestor, your SalesNest Support Specialist. I can help you streamline your team's workflow in a flash, from voice practice to assigning training modules.\n\nWhat are we tackling first?"

const PRIORITIES: { value: SupportPriority; label: string }[] = [
  { value: 'P0', label: 'Critical, blocking work' },
  { value: 'P1', label: 'High, needs attention soon' },
  { value: 'P2', label: 'Normal, when you can' },
  { value: 'P3', label: 'Low, nice to have' },
]

const PRIORITY_LABEL: Record<SupportPriority, string> = {
  P0: 'Critical',
  P1: 'High',
  P2: 'Normal',
  P3: 'Low',
}

/** Immersive Hatch learn (sales-rep course + library “Review as learner”). */
function isLearnerCoursePath(pathname: string | null): boolean {
  return Boolean(pathname && hatchLearnIsImmersivePathname(pathname))
}

export function SupportChatWidget() {
  const user = useAuthStore((s) => s.user)
  const pathname = usePathname() || ''
  // Lesson room uses a fixed Continue footer — keep Nestor clear of it.
  const clearBottomFooter =
    pathname.includes('/hatch/learn/modules/') ||
    pathname.includes('/hatch/rooms/') ||
    (pathname.includes('/library/') && pathname.includes('/preview'))
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Bubble[]>([
    { id: 'welcome', role: 'assistant', content: NESTOR_WELCOME },
  ])
  const [createTicket, setCreateTicket] = useState(false)
  const [priority, setPriority] = useState<SupportPriority>('P2')
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const resetConversation = useCallback(() => {
    setConversationId(null)
    setError(null)
    setCreateTicket(false)
    setInput('')
    setMessages([{ id: 'welcome', role: 'assistant', content: NESTOR_WELCOME }])
  }, [])

  useEffect(() => {
    if (!open) return
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open, busy])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  if (!user) return null

  const send = async () => {
    const text = input.trim()
    if (!text || busy) return
    setInput('')
    setError(null)
    setBusy(true)
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: 'user', content: text }])

    const { data, error: err } = await postSupportChat({
      message: text,
      conversation_id: conversationId,
      create_ticket: createTicket,
      priority: createTicket ? priority : undefined,
      ticket_summary: createTicket ? text.slice(0, 180) : undefined,
    })
    setBusy(false)
    setCreateTicket(false)

    if (err || !data) {
      setError(err || 'Could not reach Nestor')
      setMessages((m) => [
        ...m,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content:
            "I couldn't complete that just now. Try again in a moment, or open a ticket and our team will pick it up.",
        },
      ])
      return
    }

    setConversationId(data.conversation_id)
    setMessages((m) => [
      ...m,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        ticket: data.ticket,
      },
    ])
  }

  return (
    <FloatingAiAssistant
      open={open}
      onOpenChange={setOpen}
      onCloseReset={resetConversation}
      clearBottomFooter={clearBottomFooter}
      input={input}
      onInputChange={setInput}
      onSend={() => void send()}
      busy={busy}
      error={error}
      messagesEndRef={bottomRef}
      inputRef={inputRef}
      messages={messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        meta: m.ticket ? (
          <div className="border-t border-current/15 pt-2 text-[11px] opacity-90">
            Ticket · {PRIORITY_LABEL[m.ticket.priority] ?? m.ticket.priority}
            {m.ticket.jira_key ? ` · ${m.ticket.jira_key}` : ''}
            {m.ticket.jira_url ? (
              <>
                {' · '}
                <a
                  href={m.ticket.jira_url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  Jira
                </a>
              </>
            ) : null}
          </div>
        ) : undefined,
      }))}
      footerControls={
        <div className="flex items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-medium text-[color:var(--t2)]">
            <input
              type="checkbox"
              checked={createTicket}
              onChange={(e) => setCreateTicket(e.target.checked)}
              className="size-3.5 cursor-pointer rounded border-[color:var(--line2)] accent-[color:var(--blue)]"
            />
            Create ticket
          </label>
          {createTicket ? (
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as SupportPriority)}
              className="max-w-[min(100%,220px)] rounded-md border border-[color:var(--line2)] bg-[color:var(--s1)] px-1.5 py-0.5 text-[11px] font-medium text-[color:var(--t1)] shadow-sm dark:bg-[color:var(--s3)]"
              aria-label="Ticket priority"
            >
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      }
    />
  )
}
