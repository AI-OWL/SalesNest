'use client'

import { Layers, PenLine, Radio, Route } from 'lucide-react'
import { WORKSPACE_CARD_CLASS, WORKSPACE_ICON_WELL_CLASS } from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'

type LibraryStatsStripProps = {
  counts: { all: number; live: number; drafts: number }
  trackCount: number
}

const ACCENT = {
  catalog: 'var(--blue)',
  live: 'var(--g)',
  progress: 'var(--a)',
  tracks: 'var(--sn-purple)',
} as const

export function LibraryStatsStrip({ counts, trackCount }: LibraryStatsStripProps) {
  const items = [
    {
      label: 'In catalog',
      value: counts.all,
      hint: 'active modules',
      icon: Layers,
      accent: ACCENT.catalog,
    },
    {
      label: 'Live',
      value: counts.live,
      hint: 'published',
      icon: Radio,
      accent: ACCENT.live,
    },
    {
      label: 'In progress',
      value: counts.drafts,
      hint: 'draft & review',
      icon: PenLine,
      accent: ACCENT.progress,
    },
    {
      label: 'Tracks',
      value: trackCount,
      hint: 'learning paths',
      icon: Route,
      accent: ACCENT.tracks,
    },
  ] as const

  return (
    <div className="grid grid-cols-2 gap-3 px-7 py-5 lg:grid-cols-4 lg:gap-4">
      {items.map(({ label, value, hint, icon: Icon, accent }) => (
        <div
          key={label}
          className={cn(WORKSPACE_CARD_CLASS, 'flex min-w-0 items-center gap-3.5 px-4 py-3.5')}
        >
          <div className={cn(WORKSPACE_ICON_WELL_CLASS, 'size-10 shrink-0')} style={{ color: accent }}>
            <Icon className="size-[18px]" aria-hidden />
          </div>
          <div className="min-w-0">
            <p style={{ color: accent }} className="text-[11px] font-semibold uppercase tracking-[0.08em]">
              {label}
            </p>
            <p className="mt-1 text-[22px] font-bold tabular-nums leading-none tracking-tight text-[color:var(--t1)]">{value}</p>
            <p className="mt-1 truncate text-[13px] leading-snug text-[color:var(--t1)]/[0.58]">{hint}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
