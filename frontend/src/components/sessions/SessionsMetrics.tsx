'use client'

import type { ReactNode } from 'react'
import { ArrowRight, Users, Timer, ChartLineUp, WarningCircle } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'
import { HATCH_METRIC_KPI_TILE_CLASS } from '@/components/hatch/hatchUiTokens'
import type { SessionsPageMetrics } from '@/lib/types/sessions'

type SessionsMetricsProps = {
  metrics: SessionsPageMetrics
  onViewNeedsSessions?: () => void
}

const ICON_WELL = {
  sessions: 'bg-teal-500/15 text-teal-400 ring-1 ring-teal-500/25',
  score: 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/25',
  duration: 'bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/25',
  coaching: 'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/25',
} as const

export function SessionsMetrics({ metrics, onViewNeedsSessions }: SessionsMetricsProps) {
  return (
    <section
      aria-label="Session metrics"
      className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4"
    >
      <MetricCard
        label="Total sessions"
        icon={Users}
        iconWell={ICON_WELL.sessions}
        value={String(metrics.totalSessions)}
        delta={`+${metrics.totalThisWeek} this week`}
        deltaTone="positive"
        description={`All time · ${metrics.repCount} reps`}
      />
      <MetricCard
        label="Avg score"
        icon={ChartLineUp}
        iconWell={ICON_WELL.score}
        value={metrics.avgScore != null ? String(metrics.avgScore) : '—'}
        delta={
          metrics.avgScoreDelta != null && metrics.avgScoreDelta !== 0
            ? `↑ ${metrics.avgScoreDelta} pts`
            : null
        }
        deltaTone="positive"
        description="vs last 7 days · target 80"
      />
      <MetricCard
        label="Avg duration"
        icon={Timer}
        iconWell={ICON_WELL.duration}
        value={metrics.avgDurationMins != null ? `${metrics.avgDurationMins}m` : '—'}
        description="Per completed session"
      />
      <MetricCard
        label="Needs coaching"
        icon={WarningCircle}
        iconWell={ICON_WELL.coaching}
        value={String(metrics.needsCoaching)}
        description="Reps scored below 60 this week"
        footer={
          metrics.needsCoaching > 0 ? (
            <button
              type="button"
              onClick={onViewNeedsSessions}
              className="group mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 transition-colors hover:text-teal-500 hover:underline dark:text-teal-400 dark:hover:text-teal-300"
            >
              View sessions
              <ArrowRight
                className="h-3 w-3 transition-transform group-hover:translate-x-0.5"
                weight="bold"
                aria-hidden
              />
            </button>
          ) : null
        }
      />
    </section>
  )
}

function deltaPillClass(tone: 'positive' | 'neutral') {
  if (tone === 'positive') {
    return 'bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-300'
  }
  return 'bg-muted text-muted-foreground ring-1 ring-border'
}

function MetricCard({
  label,
  icon: Icon,
  iconWell,
  value,
  delta,
  deltaTone = 'positive',
  description,
  footer,
}: {
  label: string
  icon: typeof Users
  iconWell: string
  value: string
  delta?: string | null
  deltaTone?: 'positive' | 'neutral'
  description: string
  footer?: ReactNode
}) {
  return (
    <div
      className={cn(
        HATCH_METRIC_KPI_TILE_CLASS,
        'flex h-full min-h-[168px] flex-col sm:min-h-[172px]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--r-md)] [&_svg]:h-5 [&_svg]:w-5',
            iconWell,
          )}
        >
          <Icon weight="regular" aria-hidden />
        </div>
        {delta ? (
          <span
            className={cn(
              'max-w-[58%] shrink-0 rounded-full px-2 py-0.5 text-left text-[11px] font-semibold leading-snug tabular-nums tracking-tight',
              deltaPillClass(deltaTone),
            )}
          >
            {delta}
          </span>
        ) : null}
      </div>

      <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-[family-name:var(--font-display)] text-[28px] font-bold tabular-nums leading-none tracking-tight text-foreground sm:text-[30px]">
        {value}
      </p>

      <div className="mt-auto pt-4">
        <p className="text-[12px] leading-snug text-muted-foreground">{description}</p>
        {footer}
      </div>
    </div>
  )
}
