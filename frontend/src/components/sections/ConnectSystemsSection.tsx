'use client'

import { FormEvent, useEffect, useState } from 'react'
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Cloud,
  FileText,
  Mail,
  MessageSquare,
  Send,
  Video,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

type ConnectCard = {
  name: string
  blurb: string
  kind: 'CRM' | 'App'
  icon: LucideIcon
  mark: string
}

const ROWS = 3

const CONNECTIONS: ConnectCard[] = [
  {
    name: 'HubSpot',
    blurb: 'Pull pipeline and deal context into coaching before the next call.',
    kind: 'CRM',
    icon: Cloud,
    mark: '#ff7a59',
  },
  {
    name: 'Salesforce',
    blurb: 'Keep opportunity history next to the practice that prepares the rep.',
    kind: 'CRM',
    icon: Cloud,
    mark: '#00a1e0',
  },
  {
    name: 'Follow Up Boss',
    blurb: 'Bring real-estate follow-up into the same place reps train.',
    kind: 'CRM',
    icon: FileText,
    mark: '#4f8ef7',
  },
  {
    name: 'Gmail',
    blurb: 'Read the thread that started the deal, then coach the reply.',
    kind: 'App',
    icon: Mail,
    mark: '#ea4335',
  },
  {
    name: 'Google Calendar',
    blurb: 'See what is already booked before a rep walks into the meeting.',
    kind: 'App',
    icon: Calendar,
    mark: '#4285f4',
  },
  {
    name: 'Google Drive',
    blurb: 'Use the decks and docs the team already shares as company context.',
    kind: 'App',
    icon: FileText,
    mark: '#34a853',
  },
  {
    name: 'Slack',
    blurb: 'Keep coaching next to the channels where the team already works.',
    kind: 'App',
    icon: MessageSquare,
    mark: '#e01e5a',
  },
  {
    name: 'Outlook',
    blurb: 'Connect Microsoft mail so deal context is not trapped in the inbox.',
    kind: 'App',
    icon: Mail,
    mark: '#0a66c2',
  },
  {
    name: 'Microsoft Teams',
    blurb: 'Meet the team where conversations and files already live.',
    kind: 'App',
    icon: MessageSquare,
    mark: '#6264a7',
  },
  {
    name: 'Notion',
    blurb: 'Bring playbooks, pages, and decisions into the work reps do now.',
    kind: 'App',
    icon: FileText,
    mark: '#e8e8e8',
  },
  {
    name: 'Google Meet',
    blurb: 'Capture the live call so coaching starts from what was actually said.',
    kind: 'App',
    icon: Video,
    mark: '#34a853',
  },
  {
    name: 'Zoom',
    blurb: 'Join the meeting the buyer already uses and turn it into practice.',
    kind: 'App',
    icon: Video,
    mark: '#2d8cff',
  },
]

function columnsForWidth(width: number) {
  if (width >= 1024) return 3
  if (width >= 640) return 2
  return 1
}

function ConnectGrid({ items }: { items: ConnectCard[] }) {
  return (
    <ul className="grid h-full min-h-0 flex-1 grid-rows-3 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <li
            key={item.name}
            className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_82%,transparent)] px-4 py-3"
          >
            <div className="flex items-center justify-between gap-3">
              <span
                className="flex size-10 items-center justify-center rounded-xl border border-white/10"
                style={{ background: `color-mix(in oklab, ${item.mark} 18%, transparent)` }}
              >
                <Icon className="size-5" style={{ color: item.mark }} aria-hidden />
              </span>
              <span className="text-sn-xs font-medium text-[color:var(--text-40)]">{item.kind}</span>
            </div>
            <h3 className="mt-4 text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--text)]">
              {item.name}
            </h3>
            <p className="mt-1 line-clamp-2 text-sn-sm leading-snug text-[color:var(--text-40)]">{item.blurb}</p>
          </li>
        )
      })}
    </ul>
  )
}

export function ConnectSystemsSection() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState('')
  const [page, setPage] = useState(0)
  const [columns, setColumns] = useState(3)

  useEffect(() => {
    const sync = () => setColumns(columnsForWidth(window.innerWidth))
    sync()
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [])

  const pageSize = columns * ROWS
  const pageCount = Math.max(1, Math.ceil(CONNECTIONS.length / pageSize))
  const currentPage = Math.min(page, pageCount - 1)
  const visible = CONNECTIONS.slice(currentPage * pageSize, currentPage * pageSize + pageSize)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const tool = name.trim()
    const workEmail = email.trim()
    if (tool.length < 2 || !workEmail.includes('@')) {
      setStatus('error')
      setError('Add the tool name and a work email.')
      return
    }
    setStatus('sending')
    setError('')
    try {
      const response = await fetch('/api/landing/integration-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: tool, email: workEmail }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { detail?: string } | null
        throw new Error(body?.detail || 'Could not send that request.')
      }
      setStatus('sent')
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Could not send that request.')
    }
  }

  return (
    <section
      id="connect"
      className="relative flex h-full min-h-0 flex-col overflow-hidden px-[clamp(16px,4vw,48px)] pb-[clamp(0.75rem,2vh,1.25rem)] pt-[4.75rem]"
    >
      <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col">
        <div className="mx-auto mb-[clamp(0.6rem,1.6vh,1.25rem)] max-w-2xl shrink-0 text-center">
          <p className="font-mono text-sn-xs font-medium uppercase tracking-[0.32em] text-[#505058]">
            Connect
          </p>
          <h2 className="mt-2 font-display text-[clamp(1.55rem,3vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.035em] text-[color:var(--text)]">
            Connect SalesNest to the{' '}
            <em className="not-italic text-[#4f8ef7] [font-style:italic]">tools that know you.</em>
          </h2>
          <p className="mt-2 hidden text-sn-sm leading-relaxed text-[color:var(--text-40)] sm:block">
            Bring in the CRMs and apps your team already uses. If one is missing, send a single
            request and we add it to your system.
          </p>
        </div>

        <ConnectGrid items={visible} />
        {pageCount > 1 ? (
          <nav className="mt-3 flex shrink-0 items-center justify-center gap-4" aria-label="Connected tools">
            <button
              type="button"
              onClick={() => setPage(currentPage - 1)}
              disabled={currentPage === 0}
              aria-label="Previous tools"
              className="flex size-11 items-center justify-center rounded-full border border-[color:var(--border)] text-[color:var(--text)] hover:border-[#4f8ef7]/40 hover:bg-[#4f8ef7]/10 disabled:opacity-40"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <div className="flex gap-2">
              {Array.from({ length: pageCount }, (_, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setPage(index)}
                  aria-label={`Tools page ${index + 1}`}
                  aria-current={index === currentPage ? 'page' : undefined}
                  className={
                    index === currentPage
                      ? 'size-2.5 rounded-full bg-[#4f8ef7]'
                      : 'size-2.5 rounded-full bg-[color:var(--text-40)]/40'
                  }
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPage(currentPage + 1)}
              disabled={currentPage === pageCount - 1}
              aria-label="Next tools"
              className="flex size-11 items-center justify-center rounded-full border border-[color:var(--border)] text-[color:var(--text)] hover:border-[#4f8ef7]/40 hover:bg-[#4f8ef7]/10 disabled:opacity-40"
            >
              <ChevronRight className="size-5" aria-hidden />
            </button>
          </nav>
        ) : null}
      </div>
    </section>
  )
}
