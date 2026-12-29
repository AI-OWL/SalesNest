'use client'

import type { LabProps } from '@/components/course-player/labs/labTypes'

export function CompetitorMatrixLab({ blueprint }: LabProps) {
  const cards = blueprint.modules
    .flatMap((mod) => mod.lessons)
    .flatMap((lesson) => lesson.flashcards)
    .filter((card) => card.category === 'competitor')
  const rows = cards.length
    ? cards.slice(0, 6).map((card) => ({ title: card.front, detail: card.back }))
    : [
        {
          title: 'Discovery before comparison',
          detail: 'Ask miles, passengers, and must-have equipment before naming a cross-shop.',
        },
        {
          title: 'No invented competitor numbers',
          detail: 'If a competitor MSRP, MPG, or incentive is not sourced, do not quote it.',
        },
      ]
  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div key={row.title} className="rounded-[12px] border border-[color:var(--border-subtle)] px-3 py-2.5">
          <p className="text-sn-sm font-semibold text-[color:var(--text-primary)]">{row.title}</p>
          <p className="mt-1 text-sn-sm text-[color:var(--text-secondary)]">{row.detail}</p>
        </div>
      ))}
      <p className="text-sn-xs text-[color:var(--text-muted)]">
        Fit the {blueprint.vehicleQuery} to the buyer. Competitive claims need a source.
      </p>
    </div>
  )
}
