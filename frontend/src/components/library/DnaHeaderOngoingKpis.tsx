'use client'

import type { LearningTrack, ModuleCategory, ModuleStatus } from '@/types/module'
import { cn } from '@/lib/utils'

const ONGOING: ReadonlySet<ModuleStatus> = new Set(['draft', 'in_review', 'live'])

/** Maps module category → product audience buckets (library has no Hatch-style “course” tags). */
function audienceBucket(cat: ModuleCategory): 'new_hire' | 'experienced' | 'existing' {
  if (cat === 'new_hire') return 'new_hire'
  if (cat === 'coaching' || cat === 'custom') return 'existing'
  return 'experienced'
}

export function countOngoingModulesByAudience(tracks: LearningTrack[]) {
  const counts = { new_hire: 0, experienced: 0, existing: 0 }
  for (const t of tracks) {
    for (const m of t.modules) {
      if (!ONGOING.has(m.status)) continue
      counts[audienceBucket(m.category)] += 1
    }
  }
  return counts
}

export function DnaHeaderOngoingKpis({
  tracks,
  className,
}: {
  tracks: LearningTrack[]
  className?: string
}) {
  const c = countOngoingModulesByAudience(tracks)
  const tiles = [
    { id: 'new_hire' as const, label: 'New hire', value: c.new_hire },
    { id: 'experienced' as const, label: 'Experienced', value: c.experienced },
    { id: 'existing' as const, label: 'Existing users', value: c.existing },
  ]

  return (
    <section
      className={cn(
        'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 sm:p-5',
        className,
      )}
      aria-label="Ongoing library modules by audience"
    >
      <div className="flex flex-wrap items-end justify-between gap-2 gap-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--t3)]">Ongoing modules</p>
        <p className="text-[10px] text-[color:var(--t3)]">Draft · in review · live</p>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-[color:var(--t3)]">
        By audience focus across your library tracks
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
        {tiles.map((t) => (
          <div
            key={t.id}
            className="flex min-w-0 flex-col rounded-lg border border-[color:var(--line2)] bg-[color:var(--bg)] px-2.5 py-3 sm:px-3"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[color:var(--t3)]">{t.label}</p>
            <p className="mt-2 text-[22px] font-semibold tabular-nums leading-none tracking-tight text-[color:var(--t1)]">
              {t.value}
            </p>
            <p className="mt-2 text-[10px] leading-tight text-[color:var(--t3)]">active</p>
          </div>
        ))}
      </div>
    </section>
  )
}
