'use client'

import type { ReactNode } from 'react'
import { ArrowRight, Users, Timer, ChartLineUp, WarningCircle } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { HATCH_COMMAND_SOLID_TILE_CLASS } from '@/components/hatch/hatchUiTokens'
import type { SessionsPageMetrics } from '@/lib/types/sessions'

type SessionsMetricsProps = {
  metrics: SessionsPageMetrics
  onViewNeedsSessions?: () => void
}

export function SessionsMetrics({ metrics, onViewNeedsSessions }: SessionsMetricsProps) {
  return (
    <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
      <MetricCard
        label="Total sessions"
        icon={Users}
        value={String(metrics.totalSessions)}
        delta={`+${metrics.totalThisWeek} this week`}
        deltaClassName="text-emerald-600/95 dark:text-emerald-400/95"
        description={`All time · ${metrics.repCount} reps`}
      />
      <MetricCard
        label="Avg score"
        icon={ChartLineUp}
        value={metrics.avgScore != null ? String(metrics.avgScore) : '—'}
        delta={
          metrics.avgScoreDelta != null && metrics.avgScoreDelta !== 0
            ? `↑ ${metrics.avgScoreDelta} pts`
            : null
        }
        deltaClassName="text-emerald-600/95 dark:text-emerald-400/95"
        description="vs last 7 days · target 80"
      />
      <MetricCard
        label="Avg duration"
        icon={Timer}
        value={metrics.avgDurationMins != null ? `${metrics.avgDurationMins}m` : '—'}
        description="Per completed session"
      />
      <MetricCard
        label="Needs coaching"
        icon={WarningCircle}
        value={String(metrics.needsCoaching)}
        description="Reps scored below 60 this week"
        footer={
          metrics.needsCoaching > 0 ? (
            <button
              type="button"
              onClick={onViewNeedsSessions}
              className="group mt-3 inline-flex items-center gap-1 text-[12px] font-semibold text-muted-foreground transition-colors hover:text-emerald-600 dark:hover:text-emerald-400"
            >
              View sessions
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                weight="bold"
                aria-hidden
              />
            </button>
          ) : null
        }
      />
    </div>
  )
}

function MetricCard({
  label,
  icon: Icon,
  value,
  delta,
  deltaClassName,
  description,
  footer,
}: {
  label: string
  icon: typeof Users
  value: string
  delta?: string | null
  deltaClassName?: string
  description: string
  footer?: ReactNode
}) {
  return (
    <div
      className={cn(
        HATCH_COMMAND_SOLID_TILE_CLASS,
        'flex h-full min-h-[168px] flex-col p-6 sm:min-h-[172px] sm:p-6',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <Icon
          className="h-[22px] w-[22px] shrink-0 text-emerald-600/85 dark:text-emerald-400/90"
          weight="regular"
          aria-hidden
        />
        {delta ? (
          <span
            className={cn(
              'max-w-[52%] text-right text-[11px] font-semibold leading-snug tabular-nums tracking-tight',
              deltaClassName,
            )}
          >
            {delta}
          </span>
        ) : (
          <span className="w-px shrink-0" aria-hidden />
        )}
      </div>

      <p className="mt-6 text-[9px] font-semibold uppercase tracking-[0.22em] text-muted-foreground/75">{label}</p>
      <p className="mt-2 text-[30px] font-bold tabular-nums leading-none tracking-tight text-foreground sm:text-[32px]">
        {value}
      </p>
      <div className="mt-auto pt-5">
        <p className="text-[11px] leading-relaxed text-muted-foreground/90">{description}</p>
        {footer}
      </div>
    </div>
  )
}
