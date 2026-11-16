'use client'

import type { LucideIcon } from 'lucide-react'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'

export type DnaMetricIconTone = 'sky' | 'blue' | 'violet' | 'amber' | 'emerald' | 'orange'

const METRIC_ICON_SHELL: Record<DnaMetricIconTone, string> = {
  sky: WORKSPACE_KPI_ICON_SHELL.sky,
  blue: WORKSPACE_KPI_ICON_SHELL.blue,
  violet: WORKSPACE_KPI_ICON_SHELL.violet,
  amber: WORKSPACE_KPI_ICON_SHELL.amber,
  emerald: WORKSPACE_KPI_ICON_SHELL.emerald,
  orange: WORKSPACE_KPI_ICON_SHELL.orange,
}

export type DnaMetricCardProps = {
  title: string
  value: string
  subtitle: string
  icon: LucideIcon
  iconTone?: DnaMetricIconTone
  className?: string
  onClick?: () => void
  /** @deprecated Bars/sparklines removed — percentage lives in `value` only. */
  progress?: number
}

/** KPI tile — same chrome as owner portfolio / library (`WorkspaceKpiStatisticCard`). */
export function DnaMetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  iconTone = 'blue',
  className,
  onClick,
  progress: _progress,
}: DnaMetricCardProps) {
  return (
    <WorkspaceKpiStatisticCard
      density="compact"
      title={title}
      valueDisplay={value}
      priorDisplay={subtitle}
      headerIcon={Icon}
      headerIconShellClassName={METRIC_ICON_SHELL[iconTone]}
      onClick={onClick}
      ariaLabel={onClick ? `${title} details` : undefined}
      className={cn(className)}
      explain={subtitle ? { meaning: subtitle } : undefined}
    />
  )
}
