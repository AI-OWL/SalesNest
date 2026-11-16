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
  const total = publishedCourseCount + draftCourseCount + archivedCourseCount
  const breakdown = [
    { label: 'Live', value: publishedCourseCount.toLocaleString(), share: total ? (publishedCourseCount / total) * 100 : 0 },
    { label: 'Drafts', value: draftCourseCount.toLocaleString(), share: total ? (draftCourseCount / total) * 100 : 0 },
    { label: 'Archived', value: archivedCourseCount.toLocaleString(), share: total ? (archivedCourseCount / total) * 100 : 0 },
  ]
  const items = [
    {
      title: 'In catalog',
      valueDisplay: catalogCourseCount.toLocaleString(),
      priorDisplay: 'All active courses',
      icon: BookOpen,
      iconClass: WORKSPACE_KPI_ICON_SHELL.emerald,
      explain: {
        meaning: 'Every course in your library.',
        calculation: 'Empty drafts with no content yet are left out.',
        breakdownTitle: 'By status',
        breakdown,
      },
    },
    {
      title: 'Live',
      valueDisplay: publishedCourseCount.toLocaleString(),
      priorDisplay: 'Available to assign',
      icon: Radio,
      iconClass: WORKSPACE_KPI_ICON_SHELL.blue,
      explain: {
        meaning: 'Published courses you can assign to reps right now.',
        calculation: 'A draft becomes live once you publish it.',
      },
    },
    {
      title: 'Drafts',
      valueDisplay: draftCourseCount.toLocaleString(),
      priorDisplay: 'Still being built',
      icon: PenLine,
      iconClass: WORKSPACE_KPI_ICON_SHELL.orange,
      explain: {
        meaning: 'Courses that are still being written or reviewed. Reps can’t see them yet.',
        calculation: 'Review the modules and publish a draft to make it live.',
      },
    },
    {
      title: 'Archived',
      valueDisplay: archivedCourseCount.toLocaleString(),
      priorDisplay: 'Hidden from catalog',
      icon: Archive,
      iconClass: WORKSPACE_KPI_ICON_SHELL.violet,
      explain: {
        meaning: 'Courses you retired. They’re hidden from the catalog but kept, along with rep progress.',
      },
    },
  ]

  return (
    <section aria-label="Library KPIs" className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      {items.map((item, index) => (
        <WorkspaceKpiStatisticCard
          key={item.title}
          density="compact"
          title={item.title}
          valueDisplay={item.valueDisplay}
          priorDisplay={item.priorDisplay}
          motionDelayMs={index * 55}
          headerIcon={item.icon}
          headerIconShellClassName={item.iconClass}
          explain={item.explain}
        />
      ))}
    </section>
  )
}
