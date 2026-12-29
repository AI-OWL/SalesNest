'use client'

import { useState } from 'react'
import { resolveModelStudio } from '@/lib/course/modelStudio'
import { cn } from '@/lib/utils'
import type { LabProps } from '@/components/course-player/labs/labTypes'

export function InteriorGalleryLab({ blueprint }: LabProps) {
  const studio = resolveModelStudio(blueprint)
  const items = studio.gallery.filter((item) => item.kind === 'interior' || item.kind === 'detail')
  const gallery = items.length ? items : studio.gallery
  const [activeId, setActiveId] = useState(gallery[0]?.id || '')
  const current = gallery.find((item) => item.id === activeId) || gallery[0]

  if (!current) {
    return (
      <p className="rounded-[12px] bg-[color:var(--s3)] px-3 py-8 text-center text-sn-sm text-[color:var(--text-secondary)]">
        Cabin photo unavailable. Verify on the physical unit.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {gallery.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveId(item.id)}
            className={cn(
              'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
              current.id === item.id
                ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent)]'
                : 'text-[color:var(--text-muted)] hover:bg-[color:var(--s3)]',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-[14px] border border-[color:var(--border-subtle)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.src} alt={current.label} className="h-64 w-full object-cover" />
      </div>
      <p className="text-sn-sm text-[color:var(--text-secondary)]">{current.caption}</p>
    </div>
  )
}
