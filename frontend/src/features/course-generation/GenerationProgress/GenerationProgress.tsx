'use client'

import { useEffect, useRef } from 'react'
import { Check, Code2, Globe, Loader2 } from 'lucide-react'
import { DotMatrixSpinner } from '@/features/course-generation/GenerationProgress/DotMatrixSpinner'
import type { GenerationEvent } from '@/features/course-generation/types'
import { cn } from '@/lib/utils'

function iconFor(event: GenerationEvent, active: boolean) {
  if (active) return <Loader2 className="size-4 animate-spin text-[color:var(--blue)]" />
  if (event.status === 'complete' || event.type === 'course_complete') {
    return <Check className="size-4 text-[color:var(--t3)]" />
  }
  if (event.stage === 'research' && (event.type === 'search' || event.type === 'browse')) {
    return <Globe className="size-4 text-[color:var(--blue)]" />
  }
  return <Code2 className="size-4 text-[color:var(--t3)]" />
}

export function GenerationProgress({
  title,
  status,
  events,
}: {
  title: string
  status: 'running' | 'complete' | 'error'
  events: GenerationEvent[]
}) {
  const endRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [events.length])
  const latestSources = [...events].reverse().find((event) => event.sources?.length)?.sources || []
  const sourceCount = [...events].reverse().find((event) => event.source_count)?.source_count || 0

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-4 lg:grid-cols-[240px_1fr]">
      <aside className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
        <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Building</p>
        <div className="mt-2 flex items-center gap-2">
          {status === 'running' ? <DotMatrixSpinner label="Generating course" /> : <Check className="size-4 text-[color:var(--g)]" />}
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{title}</p>
        </div>
        <p className="mt-3 text-sn-xs text-[color:var(--t3)]">{sourceCount} sources</p>
      </aside>
      <section className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
        <h1 className="text-sn-base font-semibold text-[color:var(--t1)]">Generation activity</h1>
        <ol className="mt-3 space-y-2">
          {events.map((event, index) => {
            const active = status === 'running' && index === events.length - 1 && event.status !== 'complete'
            return (
              <li
                key={`${event.message}-${index}`}
                className={cn(
                  'flex items-start gap-3 rounded-[10px] px-2 py-2',
                  active && 'bg-[color:var(--bt)] sn-skeleton-shimmer',
                )}
              >
                <span className="mt-0.5">{iconFor(event, active)}</span>
                <div className="min-w-0">
                  <p className={cn('text-sn-sm', active ? 'font-semibold text-[color:var(--t1)]' : 'text-[color:var(--t2)]')}>
                    {event.message}
                    {event.type === 'browse' ? ` · ${event.source_count || 0} sources` : ''}
                  </p>
                  {event.sources?.length ? (
                    <div className="mt-1 flex -space-x-1">
                      {event.sources.slice(0, 4).map((source) => (
                        <span
                          key={source.domain}
                          title={source.domain}
                          className="inline-flex size-5 items-center justify-center rounded-full border border-[color:var(--s1)] bg-[color:var(--s3)] text-[9px] font-semibold uppercase text-[color:var(--t2)]"
                        >
                          {source.domain.slice(0, 1)}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ol>
        {latestSources.length ? (
          <p className="mt-3 text-sn-xs text-[color:var(--t3)]">Latest sources: {latestSources.map((item) => item.domain).join(', ')}</p>
        ) : null}
        <div ref={endRef} />
      </section>
    </div>
  )
}
