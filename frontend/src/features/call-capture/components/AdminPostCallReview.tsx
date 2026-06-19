'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronRight,
  EyeOff,
  FileText,
  Flag,
  Loader2,
  MessageSquareWarning,
  Mic,
  Minus,
  Pencil,
  Search,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import {
  getCoachingContext,
  updateManagerReview,
  type CoachingContext,
  type UnifiedSession,
} from '@/features/call-capture/sessionsApi'
import {
  buildHeaderStatCards,
  buildTeamWeekRows,
  buildVsTeamRows,
  callStatusBadgeClass,
  callStatusLabel,
  callStatusTier,
  effectiveOverallScore,
  keyMomentsForAdmin,
  repTrendCharts,
  sessionHeaderMeta,
  skillsForAdmin,
  type ScoreTone,
} from '@/features/call-capture/adminPostCallReviewData'
import {
  buildTranscriptAnnotations,
  dimensionScoreColor,
  trendClass,
  trendLabel,
} from '@/features/call-capture/postCallReviewData'
import { isRepSpeaker, resolveCallCoachingReportView } from '@/features/call-capture/callCoachingAnalysis'
import {
  formatMs,
  REPORT_BODY,
  REPORT_CAPTION,
  REPORT_MUTED,
  ReportEmptyState,
} from '@/features/call-capture/components/callCoachingReportShared'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar'
import {
  WorkspaceKpiStatisticCard,
  type WorkspaceKpiStatisticTone,
} from '@/components/ui/statistics-card-1'
import { cn } from '@/lib/utils'

type AdminTab = 'performance' | 'transcript' | 'trends' | 'team'

const REVIEW_TABS = [
  { id: 'performance' as const, label: 'Performance', icon: Sparkles },
  { id: 'transcript' as const, label: 'Transcript', icon: FileText },
  { id: 'trends' as const, label: 'Rep trends', icon: TrendingUp },
  { id: 'team' as const, label: 'Team this week', icon: Users },
]

const SCORE_KPI_CONFIG: Record<string, { icon: LucideIcon; headerIconShellClassName: string }> = {
  overall: {
    icon: Sparkles,
    headerIconShellClassName: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
  },
  discovery: {
    icon: Search,
    headerIconShellClassName: 'bg-sky-500/10 text-sky-400 ring-sky-500/25',
  },
  objections: {
    icon: MessageSquareWarning,
    headerIconShellClassName: 'bg-amber-500/10 text-amber-300 ring-amber-500/25',
  },
  talk: {
    icon: Mic,
    headerIconShellClassName: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
  },
  closing: {
    icon: Target,
    headerIconShellClassName: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/25',
  },
}

function scoreKpiDelta(tone: ScoreTone): { deltaDisplay: string; tone: WorkspaceKpiStatisticTone } {
  if (tone === 'good') return { deltaDisplay: 'Strong', tone: 'up' }
  if (tone === 'warn') return { deltaDisplay: 'Mixed', tone: 'neutral' }
  return { deltaDisplay: 'At risk', tone: 'down' }
}

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</h2>
      {description ? <p className={cn('mt-1 text-[12px]', REPORT_MUTED)}>{description}</p> : null}
    </div>
  )
}

function PerformanceTabContent({
  session,
  teamContext,
}: {
  session: UnifiedSession
  teamContext: CoachingContext | null
}) {
  const skills = useMemo(() => skillsForAdmin(session), [session])
  const moments = useMemo(() => keyMomentsForAdmin(session), [session])
  const vsTeam = useMemo(() => buildVsTeamRows(teamContext), [teamContext])

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
          <SectionHeading title="Skill breakdown" description="Six dimensions scored from this call." />
          <ul className="space-y-3">
            {skills.map((skill) => (
              <li
                key={skill.key}
                className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-4 py-3.5"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-[color:var(--t1)]">{skill.label}</span>
                  <span className="text-[13px] font-semibold tabular-nums" style={{ color: dimensionScoreColor(skill.score) }}>
                    {skill.score}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s1)]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, skill.score)}%`, background: dimensionScoreColor(skill.score) }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        {vsTeam.length ? (
          <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <SectionHeading title="vs team avg" description="Rep performance against org average (last 30 days)." />
              <div className="flex items-center gap-4 text-[10px] font-medium text-[color:var(--t2)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[color:var(--blue)]" /> Rep
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[color:color-mix(in_oklab,var(--t2)_45%,var(--s1))]" /> Team
                </span>
              </div>
            </div>
            <ul className="space-y-4">
              {vsTeam.map((row) => (
                <li key={row.key} className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-4 py-3">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <p className="text-[12px] font-medium text-[color:var(--t1)]">{row.label}</p>
                    <span className={cn('text-[10px] tabular-nums', REPORT_CAPTION)}>
                      {row.repAvg} vs {row.teamAvg}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s1)]">
                      <div
                        className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-500"
                        style={{ width: `${Math.min(100, row.repAvg)}%` }}
                      />
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s1)]">
                      <div
                        className="h-full rounded-full bg-[color:color-mix(in_oklab,var(--t2)_45%,var(--s1))] transition-all duration-500"
                        style={{ width: `${Math.min(100, row.teamAvg)}%` }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
        <SectionHeading title="Key moments" description="Wins and missed opportunities from the call." />
        <ul className="space-y-2.5">
          {moments.length ? (
            moments.map((moment, i) => {
              const positive = moment.type === 'win'
              return (
                <li
                  key={`${moment.label}-${i}`}
                  className={cn(
                    'rounded-lg border border-[color:var(--line2)] border-l-[3px] bg-[color:var(--s2)]/30 p-4',
                    positive && 'border-l-emerald-500',
                    moment.type === 'miss' && 'border-l-red-500',
                    moment.type !== 'win' && moment.type !== 'miss' && 'border-l-amber-500',
                  )}
                >
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    {moment.timestampLabel ? (
                      <span className={cn('font-mono text-[10px] font-semibold', REPORT_CAPTION)}>{moment.timestampLabel}</span>
                    ) : null}
                    <span className="text-[12px] font-semibold text-[color:var(--t1)]">{moment.label}</span>
                  </div>
                  <p className={cn('text-[13px] leading-relaxed', REPORT_BODY)}>{moment.coaching_note || moment.quote}</p>
                </li>
              )
            })
          ) : (
            <li className={cn('rounded-lg border border-dashed border-[color:var(--line2)] px-4 py-8 text-center text-[13px]', REPORT_MUTED)}>
              No key moments identified for this call.
            </li>
          )}
        </ul>
      </section>
    </div>
  )
}

function TranscriptTabContent({ session }: { session: UnifiedSession }) {
  const view = resolveCallCoachingReportView(session)!
  const lines = session.corrected_transcript ?? []
  const speakerCtx = { repName: view.repName, repSpeakerLabels: view.repSpeakerLabels }
  const annotations = useMemo(() => buildTranscriptAnnotations(session, view), [session, view])
  const repLabel = session.sales_rep_name?.split(' ')[0] || 'Rep'

  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
      <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
        <SectionHeading
          title="Full transcript"
          description="Rep messages on the right; client on the left. Annotations highlight coaching moments."
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-300">
            <Check className="size-3" aria-hidden /> Positive
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-red-500/25 bg-red-500/10 px-2 py-1 text-[10px] font-medium text-red-300">
            <X className="size-3" aria-hidden /> Missed
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-violet-500/25 bg-violet-500/10 px-2 py-1 text-[10px] font-medium text-violet-300">
            <Pencil className="size-3" aria-hidden /> Coaching note
          </span>
        </div>
      </div>

      <div className="max-h-[40rem] space-y-4 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
        {lines.length ? (
          lines.map((line, i) => {
            const isRep = isRepSpeaker(line.speaker, speakerCtx)
            const lineAnnotations = line.start_ms != null ? annotations.get(line.start_ms) ?? [] : []

            return (
              <div key={`${line.start_ms}-${i}`} className={cn('flex flex-col gap-2', isRep ? 'items-end' : 'items-start')}>
                <div
                  className={cn(
                    'max-w-[min(100%,44rem)] rounded-2xl px-4 py-3.5 shadow-sm',
                    isRep
                      ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]'
                      : 'border border-[color:var(--line2)] bg-[color:var(--s3)]',
                  )}
                >
                  <div className="mb-1.5 flex items-center gap-2">
                    <span className={cn('text-[10px] font-semibold uppercase tracking-wide', REPORT_CAPTION)}>
                      {isRep ? repLabel : line.speaker || 'Client'}
                    </span>
                    {line.start_ms != null ? (
                      <span className={cn('font-mono text-[10px]', REPORT_CAPTION)}>{formatMs(line.start_ms)}</span>
                    ) : null}
                  </div>
                  <p className="text-[14px] leading-relaxed text-[color:var(--t1)]">{line.text}</p>
                </div>

                {lineAnnotations.map((ann, j) => (
                  <div
                    key={j}
                    className={cn(
                      'max-w-[min(100%,44rem)] rounded-lg border-l-[3px] px-3.5 py-2.5 text-[12px] leading-snug',
                      ann.type === 'win' && 'border-l-emerald-500 bg-emerald-500/10 text-emerald-100',
                      ann.type === 'miss' && 'border-l-red-500 bg-red-500/10 text-red-100',
                      ann.type === 'tip' && 'border-l-violet-500 bg-violet-500/10 text-violet-100',
                      isRep ? 'mr-1' : 'ml-1',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      {ann.type === 'win' ? (
                        <Check className="size-3.5" aria-hidden />
                      ) : ann.type === 'miss' ? (
                        <X className="size-3.5" aria-hidden />
                      ) : (
                        <Pencil className="size-3.5" aria-hidden />
                      )}
                      {ann.label}
                    </span>
                    <span className="opacity-90"> — {ann.note}</span>
                  </div>
                ))}
              </div>
            )
          })
        ) : (
          <p className={cn('py-12 text-center text-[13px]', REPORT_MUTED)}>No transcript available for this call yet.</p>
        )}
      </div>
    </section>
  )
}

function TrendIcon({ trend }: { trend: 'improving' | 'declining' | 'stable' | 'inconsistent' }) {
  if (trend === 'improving') return <TrendingUp className="size-3.5" aria-hidden />
  if (trend === 'declining') return <TrendingDown className="size-3.5" aria-hidden />
  return <Minus className="size-3.5" aria-hidden />
}

function RepTrendsTabContent({ sessions, sessionId }: { sessions: UnifiedSession[]; sessionId: string }) {
  const charts = useMemo(() => repTrendCharts(sessions, sessionId), [sessions, sessionId])
  const hasHistory = charts.some((c) => c.trend.points.length > 1)

  if (!hasHistory) {
    return (
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col items-center px-6 py-14 text-center')}>
        <BarChart3 className="mb-3 size-8 text-[color:var(--t3)]" aria-hidden />
        <p className="text-[14px] font-medium text-[color:var(--t1)]">Not enough history yet</p>
        <p className={cn('mt-1 max-w-sm text-[13px]', REPORT_MUTED)}>
          Complete a few more reviewed calls to see dimension trends across the last five conversations.
        </p>
      </section>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {charts.map((chart) => {
        const max = Math.max(...chart.trend.points.map((p) => p.score), 1)
        return (
          <section key={chart.key} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[13px] font-semibold text-[color:var(--t1)]">{chart.label}</h3>
                <p className={cn('mt-1 flex items-center gap-1.5 text-[11px] font-semibold', trendClass(chart.trend.trend))}>
                  <TrendIcon trend={chart.trend.trend} />
                  {trendLabel(chart.trend.trend)}
                </p>
              </div>
              <span className={cn('rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2 py-1 text-[10px] font-medium', REPORT_CAPTION)}>
                Last {chart.trend.points.length} calls
              </span>
            </div>
            <div className="flex items-end gap-2.5 border-b border-[color:var(--line2)] pb-1" style={{ minHeight: '5.5rem' }}>
              {chart.trend.points.map((point) => (
                <div key={point.sessionId} className="flex flex-1 flex-col items-center gap-1.5">
                  <div
                    className={cn(
                      'w-full max-w-[2.75rem] rounded-t-md transition-all duration-300',
                      point.isCurrent
                        ? 'ring-2 ring-offset-2 ring-offset-[color:var(--s3)]'
                        : 'opacity-80',
                    )}
                    style={{
                      height: `${Math.max(14, (point.score / max) * 64)}px`,
                      background: point.isCurrent ? chart.color : dimensionScoreColor(point.score),
                      ...(point.isCurrent ? { boxShadow: `0 0 0 2px color-mix(in oklab, ${chart.color} 40%, transparent)` } : {}),
                    }}
                    title={`Score: ${point.score}`}
                  />
                  <span
                    className={cn(
                      'text-[10px] font-bold tabular-nums',
                      point.isCurrent ? 'text-[color:var(--t1)]' : REPORT_CAPTION,
                    )}
                  >
                    {point.score}
                  </span>
                </div>
              ))}
            </div>
            <p className={cn('mt-2 text-center text-[10px]', REPORT_CAPTION)}>Oldest → Latest (highlighted)</p>
          </section>
        )
      })}
    </div>
  )
}

function TeamWeekTabContent({
  rows,
  onSelect,
}: {
  rows: ReturnType<typeof buildTeamWeekRows>
  onSelect: (sessionId: string) => void
}) {
  return (
    <section className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden')}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
        <SectionHeading
          title="Team this week"
          description="All reps with reviewed calls in the last 7 days."
        />
        <span className={cn('rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-[11px] font-semibold tabular-nums', REPORT_CAPTION)}>
          {rows.length} {rows.length === 1 ? 'call' : 'calls'}
        </span>
      </div>

      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={row.sessionId} className="border-b border-[color:var(--line2)] last:border-b-0">
              <button
                type="button"
                onClick={() => onSelect(row.sessionId)}
                className={cn(
                  'group flex w-full items-center gap-4 px-5 py-4 text-left transition-colors sm:px-6',
                  row.isCurrent
                    ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))]'
                    : 'hover:bg-[color:var(--s2)]/50',
                )}
              >
                <span
                  className={cn(
                    'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-2 ring-offset-2 ring-offset-[color:var(--s3)]',
                    callStatusBadgeClass(row.status),
                    row.isCurrent ? 'ring-[color:var(--blue)]' : 'ring-transparent',
                  )}
                >
                  {row.repName
                    .split(/\s+/)
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[14px] font-semibold text-[color:var(--t1)]">{row.repName}</span>
                    {row.isCurrent ? (
                      <span className="rounded-full bg-[color:var(--blue)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                        Viewing
                      </span>
                    ) : null}
                  </span>
                  <span className={cn('mt-0.5 block truncate text-[12px]', REPORT_MUTED)}>
                    {row.company} · {row.dealType}
                  </span>
                  <span className={cn('mt-0.5 block text-[11px]', REPORT_CAPTION)}>{row.when}</span>
                </span>

                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-right">
                    <span
                      className="block text-[18px] font-bold tabular-nums leading-none"
                      style={{ color: row.score != null ? dimensionScoreColor(row.score) : undefined }}
                    >
                      {row.score ?? '—'}
                    </span>
                    <span
                      className={cn(
                        'mt-1.5 inline-flex rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide',
                        callStatusBadgeClass(row.status),
                      )}
                    >
                      {callStatusLabel(row.status)}
                    </span>
                  </span>
                  {!row.isCurrent ? (
                    <ChevronRight
                      className="size-4 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--t2)]"
                      aria-hidden
                    />
                  ) : (
                    <ArrowRight className="size-4 text-[color:var(--blue)]" aria-hidden />
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <Users className="mb-3 size-8 text-[color:var(--t3)]" aria-hidden />
          <p className="text-[14px] font-medium text-[color:var(--t1)]">No team calls this week</p>
          <p className={cn('mt-1 max-w-sm text-[13px]', REPORT_MUTED)}>
            When reps complete and release calls, they&apos;ll appear here for quick comparison.
          </p>
        </div>
      )}
    </section>
  )
}

export type AdminPostCallReviewProps = {
  session: UnifiedSession
  orgSessions?: UnifiedSession[]
  repRecentSessions?: UnifiedSession[]
  onSessionUpdate?: (session: UnifiedSession) => void
}

export function AdminPostCallReview({
  session,
  orgSessions = [],
  repRecentSessions = [],
  onSessionUpdate,
}: AdminPostCallReviewProps) {
  const router = useRouter()
  const { getToken } = useAuthStore()
  const [tab, setTab] = useState<AdminTab>('performance')
  const [teamContext, setTeamContext] = useState<CoachingContext | null>(null)
  const [flagBusy, setFlagBusy] = useState(false)

  const view = resolveCallCoachingReportView(session)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const token = await getToken()
      if (!token || cancelled) return
      try {
        const ctx = await getCoachingContext(session.id, { token })
        if (!cancelled) setTeamContext(ctx)
      } catch {
        if (!cancelled) setTeamContext(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [session.id, getToken])

  const handleToggleFlag = useCallback(async () => {
    const token = await getToken()
    if (!token) return
    setFlagBusy(true)
    try {
      const updated = await updateManagerReview(
        session.id,
        { flagged_for_1on1: !session.flagged_for_1on1 },
        { token },
      )
      onSessionUpdate?.(updated)
    } finally {
      setFlagBusy(false)
    }
  }, [getToken, session.flagged_for_1on1, session.id, onSessionUpdate])

  const skills = useMemo(() => skillsForAdmin(session), [session])
  const statCards = useMemo(() => buildHeaderStatCards(session, skills), [session, skills])
  const meta = sessionHeaderMeta(session)
  const overall = effectiveOverallScore(session)
  const status = callStatusTier(overall)
  const teamRows = useMemo(() => buildTeamWeekRows(orgSessions, session.id), [orgSessions, session.id])
  const repSessions = repRecentSessions.length ? repRecentSessions : [session]

  if (!view) {
    return (
      <ReportEmptyState
        message="This call review is not ready yet."
        icon={<Sparkles className="size-5 shrink-0 text-[color:var(--t3)]" aria-hidden />}
      />
    )
  }

  return (
    <div className="space-y-6">
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 sm:p-8')}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span
              className={cn(
                'inline-flex size-12 shrink-0 items-center justify-center rounded-full text-[14px] font-bold ring-2 ring-offset-2 ring-offset-[color:var(--s3)]',
                callStatusBadgeClass(status),
              )}
            >
              {meta.initials}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{meta.repName}</h2>
                <span className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-semibold', callStatusBadgeClass(status))}>
                  {callStatusLabel(status)}
                </span>
              </div>
              <p className={cn('mt-1 text-[14px]', REPORT_BODY)}>
                {meta.company}
                {meta.dealType ? ` · ${meta.dealType}` : ''}
              </p>
              <p className={cn('mt-1 text-[13px]', REPORT_MUTED)}>
                {meta.when}
                {meta.duration ? ` · ${meta.duration}` : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {!meta.repViewed ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] text-[color:var(--t2)]">
                <EyeOff className="size-3.5" aria-hidden />
                Rep hasn&apos;t viewed
              </span>
            ) : null}
            <button
              type="button"
              disabled={flagBusy}
              onClick={() => void handleToggleFlag()}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-[12px] font-medium transition-colors',
                session.flagged_for_1on1
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:color-mix(in_oklab,var(--t2)_20%,var(--line2))] hover:text-[color:var(--t1)]',
              )}
            >
              {flagBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Flag className="size-3.5" />}
              {session.flagged_for_1on1 ? 'Flagged for 1:1' : 'Flag for 1:1'}
            </button>
          </div>
        </div>
      </section>

      <section aria-label="Call scores" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {statCards.map((card, index) => {
          const cfg = SCORE_KPI_CONFIG[card.key] ?? SCORE_KPI_CONFIG.overall
          const delta = scoreKpiDelta(card.tone)
          return (
            <WorkspaceKpiStatisticCard
              key={card.key}
              title={card.label}
              valueDisplay={card.score != null ? String(card.score) : '—'}
              deltaDisplay={delta.deltaDisplay}
              tone={delta.tone}
              comparisonLead=""
              priorDisplay={card.subLabel}
              motionDelayMs={index * 55}
              headerIcon={cfg.icon}
              headerIconShellClassName={cfg.headerIconShellClassName}
            />
          )
        })}
      </section>

      <div className="border-b border-[color:var(--line2)] pb-1">
        <PageSectionTabBar tabs={REVIEW_TABS} active={tab} onChange={setTab} ariaLabel="Manager call review sections" />
      </div>

      {tab === 'performance' ? <PerformanceTabContent session={session} teamContext={teamContext} /> : null}
      {tab === 'transcript' ? <TranscriptTabContent session={session} /> : null}
      {tab === 'trends' ? <RepTrendsTabContent sessions={repSessions} sessionId={session.id} /> : null}
      {tab === 'team' ? (
        <TeamWeekTabContent rows={teamRows} onSelect={(id) => router.push(`/home/call-insights/${id}`)} />
      ) : null}
    </div>
  )
}
