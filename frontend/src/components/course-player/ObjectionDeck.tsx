'use client'

import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { OBJECTION_LEVELS, type ObjectionLevel, type TalkObjection } from '@/lib/course-schema'
import { cn } from '@/lib/utils'

const LEVEL_LABEL: Record<ObjectionLevel, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  hardcore: 'Hardcore',
}

export function ObjectionDeck({
  levels,
  fallback,
}: {
  levels?: Record<ObjectionLevel, TalkObjection[]>
  fallback?: TalkObjection[]
}) {
  const [level, setLevel] = useState<ObjectionLevel>('easy')
  const [index, setIndex] = useState(0)
  const items = levels?.[level]?.length ? levels[level] : fallback || []

  useEffect(() => {
    setIndex(0)
  }, [level])

  if (!items.length) return null
  const current = items[Math.min(index, items.length - 1)]
  const go = (next: number) => setIndex((next + items.length) % items.length)

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Objections</p>
          <p className="mt-1 text-sn-sm text-[color:var(--text-secondary)]">10 frequent objections at this level.</p>
        </div>
        <label className="flex items-center gap-2 text-sn-xs font-semibold text-[color:var(--t2)]">
          Difficulty
          <select
            value={level}
            onChange={(event) => setLevel(event.target.value as ObjectionLevel)}
            className="rounded-md bg-[color:var(--s3)] px-2 py-1.5 text-sn-sm font-semibold text-[color:var(--t1)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          >
            {OBJECTION_LEVELS.map((item) => (
              <option key={item} value={item}>
                {LEVEL_LABEL[item]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 flex items-stretch gap-1">
        <button
          type="button"
          aria-label="Previous objection"
          onClick={() => go(index - 1)}
          className="flex w-9 shrink-0 items-center justify-center rounded-md text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
        >
          <ChevronLeft className="size-5" />
        </button>
        <article className="min-w-0 flex-1 rounded-[14px] bg-[color:var(--s2)] px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--a)]">Buyer says</p>
            <p className="text-sn-xs tabular-nums text-[color:var(--text-muted)]">
              {index + 1} of {items.length}
            </p>
          </div>
          <h3 className="mt-1 text-sn-base font-semibold text-[color:var(--text-primary)]">
            “{current.question.replace(/^["“]|["”]$/g, '')}”
          </h3>
          {current.insight ? (
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--text-secondary)]">{current.insight}</p>
          ) : null}
          {current.sayThis ? (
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
          className="flex w-9 shrink-0 items-center justify-center rounded-md text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {items.map((item, itemIndex) => (
          <button
            key={`${level}-${item.question}`}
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
