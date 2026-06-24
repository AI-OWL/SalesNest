'use client'

import { BookOpen, PenLine, Radio, Route, Archive } from 'lucide-react'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'

type LibraryStatsStripProps = {
  catalogCourseCount: number
  publishedCourseCount: number
  draftCourseCount: number
  archivedCourseCount: number
  trackCount: number
}

export function LibraryStatsStrip({
  catalogCourseCount,
  publishedCourseCount,
  draftCourseCount,
  archivedCourseCount,
  trackCount,
}: LibraryStatsStripProps) {
  const items = [
    {
      title: 'In catalog',
      valueDisplay: catalogCourseCount.toLocaleString(),
      priorDisplay: 'All active courses',
      icon: BookOpen,
      iconClass: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/25',
    },
    {
      title: 'Live',
      valueDisplay: publishedCourseCount.toLocaleString(),
      priorDisplay: 'Available to assign',
      icon: Radio,
      iconClass:
        'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)] ring-[color:color-mix(in_oklab,var(--blue)_30%,transparent)]',
    },
    {
      title: 'Drafts',
      valueDisplay: draftCourseCount.toLocaleString(),
      priorDisplay: 'Still being built',
      icon: PenLine,
      iconClass: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
    },
    {
      title: 'Archived',
      valueDisplay: archivedCourseCount.toLocaleString(),
      priorDisplay: 'Hidden from catalog',
      icon: Archive,
      iconClass: 'bg-[color:var(--s4)] text-[color:var(--t2)] ring-[color:var(--line)]',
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
    <section aria-label="Library KPIs" className="grid grid-cols-1 gap-3 px-7 py-5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-5">
      {items.map((item, index) => (
        <WorkspaceKpiStatisticCard
          key={item.title}
          title={item.title}
          valueDisplay={item.valueDisplay}
          deltaDisplay="—"
          tone="neutral"
          comparisonLead=""
          priorDisplay={item.priorDisplay}
          motionDelayMs={index * 55}
          headerIcon={item.icon}
          headerIconShellClassName={item.iconClass}
        />
      ))}
    </section>
  )
}
