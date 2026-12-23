'use client'

import { useMemo, useState } from 'react'
import type { ExplainerItem, WatchLink } from '@/types/course-blueprint'
import { cn } from '@/lib/utils'

const TOPICS: { id: string; label: string }[] = [
  { id: 'exterior', label: 'Exterior' },
  { id: 'interior', label: 'Interior' },
  { id: 'engine', label: 'Engine' },
  { id: 'mileage', label: 'Mileage' },
  { id: 'plain', label: 'Plain English' },
]

export function LearnExplainers({
  explainers,
  watchLinks,
}: {
  explainers?: ExplainerItem[]
  watchLinks?: WatchLink[]
}) {
  const available = useMemo(() => {
    const topics = new Set((explainers || []).map((item) => item.topic))
    return TOPICS.filter((topic) => topics.has(topic.id))
  }, [explainers])
  const [topic, setTopic] = useState(available[0]?.id || 'plain')
  const rows = (explainers || []).filter((item) => item.topic === topic)
  const watches = (watchLinks || []).filter(
    (item) => !item.topics?.length || item.topics.includes(topic) || topic === 'plain',
  )
  const featured = watches.slice(0, 2)
  const extra = watches.slice(2)

  if (!explainers?.length && !watchLinks?.length) return null

  return (
    <div className="space-y-4">
      {available.length ? (
        <section className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">Say it the way a customer hears it</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
            Learn the tech term, then the plain line you can actually use on the lot.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {available.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTopic(item.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-sn-xs font-semibold',
                  topic === item.id
                    ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                    : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-3">
            {rows.map((item) => (
              <article key={item.title} className="rounded-[12px] bg-[color:var(--s3)] px-3 py-3">
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{item.title}</p>
                <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                  {item.techTerm}
                </p>
                <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{item.plainTalk}</p>
                <p className="mt-2 text-sn-sm text-[color:var(--t1)]">
                  <span className="font-semibold">Say this: </span>
                  {item.customerLine}
                </p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {watches.length ? (
        <section className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">Watch a walkthrough</h2>
          <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
            Reviewer videos help you hear the explanation. Quote Honda specs, not opinions.
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {featured.map((item) => (
              <article key={item.videoId} className="overflow-hidden rounded-[12px] border border-[color:var(--line2)]">
                <div className="aspect-video bg-[color:var(--s3)]">
                  <iframe
                    title={item.title}
                    src={`https://www.youtube.com/embed/${item.videoId}`}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
                <div className="p-3">
                  <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{item.title}</p>
                  <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{item.source}</p>
                  <p className="mt-1 text-sn-xs text-[color:var(--t2)]">{item.why}</p>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex text-sn-xs font-semibold text-[color:var(--blue)] hover:underline"
                  >
                    Open on YouTube
                  </a>
                </div>
              </article>
            ))}
          </div>
          {extra.length ? (
            <ul className="mt-3 space-y-1.5">
              {extra.map((item) => (
                <li key={item.videoId}>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sn-sm font-medium text-[color:var(--blue)] hover:underline"
                  >
                    {item.source}: {item.title}
                  </a>
                  <p className="text-sn-xs text-[color:var(--t3)]">{item.why}</p>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
