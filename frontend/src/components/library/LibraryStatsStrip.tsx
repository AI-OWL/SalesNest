'use client'

import { BookOpen, PenLine, Radio, Archive } from 'lucide-react'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'

type LibraryStatsStripProps = {
  catalogCourseCount: number
  publishedCourseCount: number
  draftCourseCount: number
  archivedCourseCount: number
}

export function LibraryStatsStrip({
  catalogCourseCount,
  publishedCourseCount,
  draftCourseCount,
  archivedCourseCount,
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
  ] as const

  return (
    <section aria-label="Library KPIs" className="grid grid-cols-1 gap-3 px-7 py-5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      {items.map((item, index) => (
        <WorkspaceKpiStatisticCard
          key={item.title}
          title={item.title}
          valueDisplay={item.valueDisplay}
<<<<<<< HEAD
          deltaDisplay="·"
=======
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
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
