'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { BookOpen, Lightbulb, Minus, TrendingDown, TrendingUp } from 'lucide-react'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import { isRepSpeaker, resolveCallCoachingReportView } from '@/features/call-capture/callCoachingAnalysis'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  buildImprovementPoints,
  buildTranscriptAnnotations,
  dimensionScoreColor,
  resolveKeyMomentCards,
  trendClass,
  trendLabel,
  type DimensionTrend,
  type HatchModuleSuggestion,
  type PerformanceDimension,
  type PostCallDimensionKey,
} from '@/features/call-capture/postCallReviewData'
import {
  formatMs,
  momentStyles,
  momentTypeLabel,
  REPORT_BODY,
  REPORT_CAPTION,
  REPORT_MUTED,
} from '@/features/call-capture/components/callCoachingReportShared'

export function DimensionBar({
  label,
  score,
  insight,
  variant = 'rep',
}: {
  label: string
  score: number
  insight: string
  variant?: 'rep' | 'manager'
}) {
  const barColor = dimensionScoreColor(score)
  const isManager = variant === 'manager'

  return (
    <article
      className={cn(
        'rounded-lg p-4',
        isManager
          ? 'bg-[color:var(--s2)]/50'
          : 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40',
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-[13px] font-medium text-[color:var(--t1)]">{label}</h3>
        <span className="text-[13px] font-semibold tabular-nums" style={{ color: barColor }}>
          {score}
        </span>
      </div>
      <div className="mb-2.5 h-1.5 overflow-hidden rounded-full bg-[color:var(--s1)]">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${Math.min(100, score)}%`, background: barColor }}
        />
      </div>
      <p className={cn('text-[12px] leading-relaxed', REPORT_BODY)}>{insight}</p>
    </article>
  )
}

export function PerformanceTab({
  session,
  dimensions,
  variant = 'rep',
}: {
  session: UnifiedSession
  dimensions: PerformanceDimension[]
  variant?: 'rep' | 'manager'
}) {
  const view = resolveCallCoachingReportView(session)!
  const moments = resolveKeyMomentCards(session, view)

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {dimensions.map((dim) => (
          <DimensionBar key={dim.key} label={dim.label} score={dim.score} insight={dim.insight} variant={variant} />
        ))}
      </div>

      {moments.length ? (
        <section
          className={cn(
            variant === 'manager' ? 'pt-2' : cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6'),
          )}
        >
          <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Key moments</h2>
          {variant !== 'manager' ? (
            <p className={cn('mt-1 text-[12px]', REPORT_MUTED)}>
              Specific timestamps where something went well, needed work, or is worth repeating.
            </p>
          ) : null}
          <div className={cn('grid gap-2.5 sm:grid-cols-2', variant === 'manager' ? 'mt-3' : 'mt-5 lg:grid-cols-3')}>
            {moments.map((moment, i) => {
              const styles = momentStyles(moment.type)
              const Icon = styles.icon
              const tone = moment.type === 'win' ? 'good' : moment.type === 'miss' ? 'bad' : 'warn'
              return (
                <article
                  key={`${moment.label}-${i}`}
                  className={cn(
                    'rounded-lg border-l-[3px] p-3.5',
                    variant === 'manager'
                      ? 'border border-[color:var(--line2)] bg-[color:var(--s2)]/40'
                      : 'border border-[color:var(--line2)] bg-[color:var(--s2)]/50',
                    tone === 'good' && 'border-l-emerald-500',
                    tone === 'warn' && 'border-l-amber-500',
                    tone === 'bad' && 'border-l-red-500',
                  )}
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    {moment.timestampLabel ? (
                      <span className={cn('font-mono text-[10px] font-semibold', REPORT_CAPTION)}>
                        {moment.timestampLabel}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                        styles.badge,
                      )}
                    >
                      <Icon className="size-3" aria-hidden />
                      {momentTypeLabel(moment.type)}
                    </span>
                  </div>
                  <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">{moment.label}</h3>
                  {moment.coaching_note ? (
                    <p className={cn('mt-2 text-[12px] leading-relaxed', REPORT_BODY)}>{moment.coaching_note}</p>
                  ) : null}
                </article>
              )
            })}
          </div>
        </section>
      ) : null}
    </div>
  )
}

export function TranscriptTab({
  session,
  repLabel = 'You',
  variant = 'rep',
}: {
  session: UnifiedSession
  repLabel?: string
  variant?: 'rep' | 'manager'
}) {
  const view = resolveCallCoachingReportView(session)!
  const lines = session.corrected_transcript ?? []
  const speakerCtx = { repName: view.repName, repSpeakerLabels: view.repSpeakerLabels }
  const annotations = useMemo(() => buildTranscriptAnnotations(session, view), [session, view])

  return (
    <section className={cn(variant === 'manager' ? '' : cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6'))}>
      {variant !== 'manager' ? (
        <>
          <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">Full transcript</h2>
          <p className={cn('mt-1 text-[12px]', REPORT_MUTED)}>
            Rep lines are filled; client lines are outlined. Annotations flag notable moments.
          </p>
        </>
      ) : null}

      {lines.length ? (
        <div className={cn('max-h-[36rem] space-y-3 overflow-y-auto pr-1', variant === 'manager' ? '' : 'mt-5')}>
          {lines.map((line, i) => {
            const isRep = isRepSpeaker(line.speaker, speakerCtx)
            const lineAnnotations = line.start_ms != null ? annotations.get(line.start_ms) ?? [] : []

            return (
              <div key={`${line.start_ms}-${i}`} className={cn('flex flex-col gap-1.5', isRep ? 'items-end' : 'items-start')}>
                <div
                  className={cn(
                    'max-w-[min(100%,42rem)] rounded-2xl px-4 py-3 text-[13px] leading-relaxed',
                    isRep
                      ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--t1)]'
                      : 'border border-[color:var(--line2)] bg-transparent text-[color:var(--t2)]',
                  )}
                >
                  <div className="mb-1 flex items-center gap-2">
                    <span className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>
                      {isRep ? repLabel : line.speaker || 'Client'}
                    </span>
                    {line.start_ms != null ? (
                      <span className={cn('font-mono text-[10px]', REPORT_CAPTION)}>{formatMs(line.start_ms)}</span>
                    ) : null}
                  </div>
                  <p>{line.text}</p>
                </div>

                {lineAnnotations.map((ann, j) => (
                  <div
                    key={j}
                    className={cn(
                      'max-w-[min(100%,42rem)] rounded-md border-l-[3px] px-3 py-2 text-[11px] leading-relaxed',
                      ann.type === 'win' && 'border-l-emerald-500 bg-emerald-500/8 text-emerald-100',
                      ann.type === 'miss' && 'border-l-red-500 bg-red-500/8 text-red-100',
                      ann.type === 'tip' && 'border-l-amber-500 bg-amber-500/8 text-amber-100',
                      isRep ? 'mr-1' : 'ml-1',
                    )}
                  >
                    <span className="font-semibold">{ann.label}</span>
                    <span className="opacity-90"> — {ann.note}</span>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      ) : (
        <p className={cn('mt-5 text-[13px]', REPORT_MUTED)}>No transcript available for this call yet.</p>
      )}
    </section>
  )
}

export function HatchModuleCard({ suggestion }: { suggestion: HatchModuleSuggestion }) {
  const href = suggestion.moduleId ? `/hatch/learn/modules/${suggestion.moduleId}` : '/home/programs'

  return (
    <section className="rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
            <BookOpen className="size-3.5" aria-hidden />
            Recommended Hatch module
          </p>
          <h3 className="mt-2 text-[15px] font-semibold text-[color:var(--t1)]">{suggestion.title}</h3>
          <p className={cn('mt-1 text-[12px]', REPORT_MUTED)}>{suggestion.reason}</p>
          <p className={cn('mt-2 text-[11px]', REPORT_CAPTION)}>~{suggestion.durationMin} min</p>
        </div>
        <Button asChild className="shrink-0 rounded-[10px]">
          <Link href={href}>Start module</Link>
        </Button>
      </div>
    </section>
  )
}

export function ImprovementsTab({
  session,
  dimensions,
  moduleSuggestion,
}: {
  session: UnifiedSession
  dimensions: PerformanceDimension[]
  moduleSuggestion: HatchModuleSuggestion
}) {
  const view = resolveCallCoachingReportView(session)!
  const points = buildImprovementPoints(session, view, dimensions)

  return (
    <div className="space-y-5">
      <div className="space-y-4">
        {points.map((point, i) => (
          <article key={i} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-[color:var(--s2)] text-[11px] font-bold text-[color:var(--t1)]">
                {i + 1}
              </span>
              <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                {point.dimensionLabel}
              </span>
            </div>
            <h3 className="text-[15px] font-semibold text-[color:var(--t1)]">{point.title}</h3>
            <p className={cn('mt-2 text-[13px] leading-relaxed', REPORT_BODY)}>{point.explanation}</p>
            <div className="mt-4 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                <Lightbulb className="size-3" aria-hidden />
                Try this instead
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-emerald-50/95">{point.alternative}</p>
            </div>
          </article>
        ))}
      </div>

      <HatchModuleCard suggestion={moduleSuggestion} />
    </div>
  )
}

function TrendIcon({ trend }: { trend: DimensionTrend['trend'] }) {
  if (trend === 'improving') return <TrendingUp className="size-3.5" aria-hidden />
  if (trend === 'declining') return <TrendingDown className="size-3.5" aria-hidden />
  return <Minus className="size-3.5" aria-hidden />
}

export function TrendsTab({
  trends,
  teamAverages,
  emptyMessage = 'Complete a few more reviewed calls to see dimension trends across the last five conversations.',
}: {
  trends: DimensionTrend[]
  teamAverages?: Partial<Record<PostCallDimensionKey, number>>
  emptyMessage?: string
}) {
  const hasHistory = trends.some((t) => t.points.length > 1)

  if (!hasHistory) {
    return (
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6')}>
        <p className={cn('text-[13px]', REPORT_BODY)}>{emptyMessage}</p>
      </section>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {trends.map((row) => {
        const max = Math.max(...row.points.map((p) => p.score), teamAverages?.[row.key] ?? 0, 1)
        const teamAvg = teamAverages?.[row.key]
        return (
          <section key={row.key} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5')}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">{row.label}</h3>
                <p className={cn('mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold', trendClass(row.trend))}>
                  <TrendIcon trend={row.trend} />
                  {trendLabel(row.trend)}
                </p>
              </div>
              <div className="text-right">
                <span className={cn('text-[10px]', REPORT_CAPTION)}>Last {row.points.length} calls</span>
                {teamAvg != null ? (
                  <p className={cn('mt-0.5 text-[10px] font-semibold tabular-nums', REPORT_MUTED)}>
                    Team avg: {teamAvg}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="relative flex items-end gap-2" style={{ minHeight: '4.5rem' }}>
              {teamAvg != null ? (
                <div
                  className="pointer-events-none absolute left-0 right-0 z-10 border-t border-dashed border-[color:color-mix(in_oklab,var(--t2)_55%,transparent)]"
                  style={{ bottom: `${Math.max(12, (teamAvg / max) * 56) + 28}px` }}
                  aria-hidden
                />
              ) : null}
              {row.points.map((point) => (
                <div key={point.sessionId} className="relative z-0 flex flex-1 flex-col items-center gap-1.5">
                  <div
                    className={cn(
                      'w-full max-w-[2.5rem] rounded-t-md transition-all',
                      point.isCurrent
                        ? 'ring-2 ring-[color:var(--blue)] ring-offset-2 ring-offset-[color:var(--s3)]'
                        : '',
                    )}
                    style={{
                      height: `${Math.max(12, (point.score / max) * 56)}px`,
                      background: point.isCurrent ? 'var(--blue)' : dimensionScoreColor(point.score),
                      opacity: point.isCurrent ? 1 : 0.75,
                    }}
                    title={`${point.label}: ${point.score}`}
                  />
                  <span
                    className={cn(
                      'text-[9px] font-semibold tabular-nums',
                      point.isCurrent ? 'text-[color:var(--blue)]' : REPORT_CAPTION,
                    )}
                  >
                    {point.score}
                  </span>
                  <span className={cn('text-[9px] text-center leading-tight', REPORT_CAPTION)}>{point.label}</span>
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
