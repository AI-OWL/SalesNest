'use client'

import { BookOpen, PenLine, Radio, Route, Archive } from 'lucide-react'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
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
      iconClass: WORKSPACE_KPI_ICON_SHELL.emerald,
    },
    {
      title: 'Live',
      valueDisplay: publishedCourseCount.toLocaleString(),
      priorDisplay: 'Available to assign',
      icon: Radio,
      iconClass: WORKSPACE_KPI_ICON_SHELL.blue,
    },
    {
      title: 'Drafts',
      valueDisplay: draftCourseCount.toLocaleString(),
      priorDisplay: 'Still being built',
      icon: PenLine,
      iconClass: WORKSPACE_KPI_ICON_SHELL.orange,
    },
    {
      title: 'Archived',
      valueDisplay: archivedCourseCount.toLocaleString(),
      priorDisplay: 'Hidden from catalog',
      icon: Archive,
      iconClass: WORKSPACE_KPI_ICON_SHELL.neutral,
    },
    {
      title: 'Tracks',
      valueDisplay: trackCount.toLocaleString(),
      priorDisplay: 'Learning paths',
      icon: Route,
      iconClass: WORKSPACE_KPI_ICON_SHELL.violet,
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
