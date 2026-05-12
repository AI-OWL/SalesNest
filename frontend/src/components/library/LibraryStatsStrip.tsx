'use client'

import { BookOpen, Layers, PenLine, Radio, Route } from 'lucide-react'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'

type LibraryStatsStripProps = {
  counts: { all: number; live: number; drafts: number; courses: number }
  trackCount: number
}

export function LibraryStatsStrip({ counts, trackCount }: LibraryStatsStripProps) {
  const items = [
    {
      title: 'In catalog',
      valueDisplay: counts.all.toLocaleString(),
      priorDisplay: 'Active modules',
      icon: Layers,
      iconClass: 'bg-sky-500/10 text-sky-400 ring-sky-500/25',
    },
    {
      title: 'Live',
      valueDisplay: counts.live.toLocaleString(),
      priorDisplay: 'Published',
      icon: Radio,
      iconClass: 'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)] ring-[color:color-mix(in_oklab,var(--blue)_30%,transparent)]',
    },
    {
      title: 'In progress',
      valueDisplay: counts.drafts.toLocaleString(),
      priorDisplay: 'Draft & review',
      icon: PenLine,
      iconClass: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
    },
    {
      title: 'Courses',
      valueDisplay: counts.courses.toLocaleString(),
      priorDisplay: 'Programs (multi-module)',
      icon: BookOpen,
      iconClass: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25',
    },
    {
      title: 'Tracks',
      valueDisplay: trackCount.toLocaleString(),
      priorDisplay: 'Learning paths',
      icon: Route,
      iconClass: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
    },
  ] as const

  return (
    <section aria-label="Module KPIs" className="grid grid-cols-1 gap-3 px-7 py-5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-5">
      {items.map((item, index) => (
        <WorkspaceKpiStatisticCard
          key={item.title}
          title={item.title}
          valueDisplay={item.valueDisplay}
          deltaDisplay="—"
          tone="neutral"
          comparisonLead="scope"
          priorDisplay={item.priorDisplay}
          motionDelayMs={index * 55}
          headerIcon={item.icon}
          headerIconShellClassName={item.iconClass}
        />
      ))}
    </section>
  )
}
