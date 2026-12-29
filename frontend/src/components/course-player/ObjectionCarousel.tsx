'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { TalkObjection } from '@/lib/course-schema'
import { cn } from '@/lib/utils'

export function ObjectionCarousel({ items }: { items: TalkObjection[] }) {
  const [index, setIndex] = useState(0)
  if (!items.length) return null
  const current = items[Math.min(index, items.length - 1)]
  const go = (next: number) => setIndex((next + items.length) % items.length)

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Common objections</p>
        <p className="text-sn-xs tabular-nums text-[color:var(--text-muted)]">
          {index + 1} of {items.length}
        </p>
      </div>
      <div className="mt-2 flex items-stretch gap-2">
        <button
          type="button"
          aria-label="Previous objection"
          onClick={() => go(index - 1)}
          className="flex w-10 shrink-0 items-center justify-center rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
        >
          <ChevronLeft className="size-4" />
        </button>
        <article className="min-w-0 flex-1 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--a)]">Buyer says</p>
          <h3 className="mt-1 text-sn-base font-semibold text-[color:var(--text-primary)]">“{current.question.replace(/^["“]|["”]$/g, '')}”</h3>
          {current.insight ? (
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--text-secondary)]">{current.insight}</p>
          ) : null}
          {current.sayThis && current.sayThis !== current.insight ? (
            <div className="mt-3 rounded-[10px] bg-[color:var(--bt)] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">Say this</p>
              <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--text-primary)]">{current.sayThis}</p>
            </div>
          ) : null}
        </article>
        <button
          type="button"
          aria-label="Next objection"
          onClick={() => go(index + 1)}
          className="flex w-10 shrink-0 items-center justify-center rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {items.map((item, itemIndex) => (
          <button
            key={item.question}
            type="button"
            aria-label={`Show objection ${itemIndex + 1}`}
            onClick={() => setIndex(itemIndex)}
            className={cn('h-1.5 rounded-full', itemIndex === index ? 'w-5 bg-[color:var(--blue)]' : 'w-1.5 bg-[color:var(--s4)]')}
          />
        ))}
      </div>
    </div>
  )
}
