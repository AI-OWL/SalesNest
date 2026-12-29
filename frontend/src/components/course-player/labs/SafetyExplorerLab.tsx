'use client'

import { useState } from 'react'
import { resolveModelStudio } from '@/lib/course/modelStudio'
import { cn } from '@/lib/utils'
import type { LabProps } from '@/components/course-player/labs/labTypes'

export function SafetyExplorerLab({ blueprint }: LabProps) {
  const studio = resolveModelStudio(blueprint)
  const items = studio.sensing.length
    ? studio.sensing
    : [
        {
          title: 'Confirm standard driver assists on this VIN',
          body: 'Do not promise trim-only assists from a brochure photo.',
        },
      ]
  const [active, setActive] = useState(items[0].title)
  const current = items.find((item) => item.title === active) || items[0]
  return (
    <div className="grid gap-3 lg:grid-cols-[220px_1fr]">
      <div className="space-y-1">
        {items.map((item) => (
          <button
            key={item.title}
            type="button"
            onClick={() => setActive(item.title)}
            className={cn(
              'block w-full rounded-md px-2.5 py-2 text-left text-sn-xs font-semibold hover:bg-[color:var(--s3)]',
              active === item.title ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent)]' : 'text-[color:var(--text-secondary)]',
            )}
          >
            {item.title}
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
        {current.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current.image} alt="" className="h-44 w-full object-cover" />
        ) : null}
        <div className="p-4">
          <p className="text-sn-sm font-semibold text-[color:var(--text-primary)]">{current.title}</p>
          {current.appliesTo ? (
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--a)]">{current.appliesTo}</p>
          ) : null}
          <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--text-secondary)]">{current.body}</p>
        </div>
      </div>
    </div>
  )
}
