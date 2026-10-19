'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  EyeOff,
  FileText,
  Flag,
  Loader2,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import {
  updateManagerReview,
  type UnifiedSession,
} from '@/features/call-capture/sessionsApi'
import {
  buildHeaderStatCards,
  buildTeamWeekRows,
  callStatExplain,
  callStatusBadgeClass,
  callStatusLabel,
  callStatusTier,
  detectDecliningPattern,
  effectiveOverallScore,
  keyMomentsForAdmin,
  managerScoreColor,
  repTrendCharts,
  resolvePatternSummary,
  sessionHeaderMeta,
  statCardDeltaLabel,
  statCardIconShellClass,
  statCardKpiTone,
  skillAccentStyle,
  skillRowScoreColor,
  SKILL_ICONS,
  SKILL_SHORT_LABELS,
  skillsForAdmin,
  talkDistribution,
  trendBarLabel,
  trendNote,
  type StatCardModel,
} from '@/features/call-capture/adminPostCallReviewData'
import { CallTranscriptPanel } from '@/features/call-capture/components/CallTranscriptPanel'
import { trendLabel, type PostCallDimensionKey } from '@/features/call-capture/postCallReviewData'
import { resolveCallCoachingReportView } from '@/features/call-capture/callCoachingAnalysis'
import {
  momentStyles,
  momentTypeLabel,
  REPORT_BODY,
  REPORT_CAPTION,
  REPORT_MUTED,
  ReportEmptyState,
} from '@/features/call-capture/components/callCoachingReportShared'
import { fetchHatchCoursesForLibrary } from '@/lib/library/hatchCoursesForLibrary'
import { rankHatchModules } from '@/features/call-capture/postCallReviewData'
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome'
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type AdminTab = 'performance' | 'transcript' | 'trends' | 'team'

const REVIEW_TABS = [
  { id: 'performance' as const, label: 'Performance', icon: Sparkles },
  { id: 'transcript' as const, label: 'Transcript', icon: FileText },
  { id: 'trends' as const, label: 'Rep trends', icon: TrendingUp },
  { id: 'team' as const, label: 'Team this week', icon: Users },
]

function ManagerStatCard({ card, index }: { card: StatCardModel; index: number }) {
  const Icon = card.skillKey ? (SKILL_ICONS[card.skillKey] ?? Target) : Target
  const tone = statCardKpiTone(card.score, card.variant)
  const deltaLabel = statCardDeltaLabel(card.score, card.variant)

  return (
    <WorkspaceKpiStatisticCard
      title={card.label}
      valueDisplay={card.score != null ? String(card.score) : '0'}
      deltaDisplay={deltaLabel}
      tone={tone}
      priorDisplay={card.subLabel}
      motionDelayMs={index * 55}
      headerIcon={Icon}
      headerIconShellClassName={statCardIconShellClass(card.variant, card.skillKey)}
      explain={callStatExplain(card)}
    />
  )
}

function PatternSummaryBar({ summary }: { summary: string }) {
  return (
    <div className="flex gap-3 rounded-xl border border-[color:color-mix(in_oklab,var(--pu)_28%,var(--line2))] bg-[color:var(--put)] px-5 py-4">
      <Sparkles className="mt-0.5 size-5 shrink-0 text-[color:var(--pu)]" aria-hidden />
      <p className="text-sn-base leading-relaxed text-[color:var(--t1)]">{summary}</p>
    </div>
  )
}

function SkillIcon({ skillKey }: { skillKey: PostCallDimensionKey }) {
  const Icon = SKILL_ICONS[skillKey] ?? Sparkles
  const accent = skillAccentStyle(skillKey)

  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ring-[color:var(--line2)]"
      style={{
        background: accent.background,
        color: accent.color,
      }}
    >
      <Icon className="size-4" aria-hidden />
    </span>
  )
}

function PerformanceTabContent({
  session,
  repSessions,
}: {
  session: UnifiedSession
  repSessions: UnifiedSession[]
}) {
  const skills = useMemo(() => skillsForAdmin(session), [session])
  const moments = useMemo(() => keyMomentsForAdmin(session), [session])
  const talk = useMemo(() => talkDistribution(session), [session])
  const decliningPattern = useMemo(
    () => detectDecliningPattern(repSessions, session.id),
    [repSessions, session.id],
  )

  const [assigning, setAssigning] = useState(false)
  const [assignFlash, setAssignFlash] = useState(false)

  const winCount = moments.filter((m) => m.type === 'win').length
  const missCount = moments.filter((m) => m.type === 'miss').length

  const handleAssignCourse = async () => {
    if (!session.sales_rep_id || !decliningPattern) return
    setAssigning(true)
    try {
      const courses = await fetchHatchCoursesForLibrary()
      const modules = courses.flatMap((c) =>
        (c.hatch_module_outline ?? []).map((m) => ({ id: m.id, title: m.title })),
      )
      const ranked = rankHatchModules(skills, modules, 1)
      const moduleId = ranked[0]?.moduleId
      if (!moduleId) {
        window.open('/hatch/admin/course', '_blank', 'noopener,noreferrer')
        return
      }
      const res = await fetch(`/api/modules/${moduleId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rep_ids: [session.sales_rep_id],
          module_title: ranked[0]?.title ?? 'Module',
        }),
      })
      if (res.ok) {
        setAssignFlash(true)
        window.setTimeout(() => setAssignFlash(false), 2500)
      }
    } finally {
      setAssigning(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left — Skill scores */}
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
          <div className="mb-5 flex items-center gap-2 border-b border-[color:var(--line2)] pb-4">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]">
              <BarChart3 className="size-4 text-[color:var(--blue)]" aria-hidden />
            </span>
            <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Skill scores</h2>
          </div>

          <ul>
            {skills.map((skill, i) => (
              <li
                key={skill.key}
                className={cn(
                  'flex items-center gap-3 py-3.5',
                  i < skills.length - 1 && 'border-b border-[color:var(--line2)]',
                )}
              >
                <SkillIcon skillKey={skill.key} />
                <span className="w-32 shrink-0 text-sn-sm font-medium text-[color:var(--t1)]">
                  {SKILL_SHORT_LABELS[skill.key] ?? skill.label}
                </span>
                <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s1)]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, skill.score)}%`,
                      background: skillRowScoreColor(skill.score),
                    }}
                  />
                </div>
                <span
                  className="w-8 shrink-0 text-right text-sn-sm font-semibold tabular-nums"
                  style={{ color: skillRowScoreColor(skill.score) }}
                >
                  {skill.score}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-5 border-t border-[color:var(--line2)] pt-5">
            <p className="mb-3 text-sn-xs font-semibold text-[color:var(--t1)]">Talk distribution</p>
            {talk.repPct != null && talk.clientPct != null ? (
              <>
                <div className="flex h-4 overflow-hidden rounded-full">
                  <div className="bg-[color:var(--blue)] transition-all" style={{ width: `${talk.repPct}%` }} />
                  <div className="bg-[color:var(--g)] transition-all" style={{ width: `${talk.clientPct}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-sn-xs font-medium">
                  <span className="text-[color:var(--blue)]">Rep {talk.repPct}%</span>
                  <span className="text-[color:var(--g)]">Client {talk.clientPct}%</span>
                </div>
              </>
            ) : (
              <p className={cn('text-sn-xs', REPORT_MUTED)}>Talk ratio unavailable for this call.</p>
            )}
          </div>
        </section>

        {/* Right — What happened */}
        <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--line2)] pb-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]">
                <Clock className="size-4 text-[color:var(--blue)]" aria-hidden />
              </span>
              <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">What happened</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {winCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--gt)] px-2.5 py-1 text-sn-xs font-bold text-[color:var(--g)]">
                  {winCount} win{winCount === 1 ? '' : 's'}
                </span>
              ) : null}
              {missCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--rt)] px-2.5 py-1 text-sn-xs font-bold text-[color:var(--r)]">
                  {missCount} miss{missCount === 1 ? '' : 'es'}
                </span>
              ) : null}
            </div>
          </div>

          <ul className="space-y-3">
            {moments.length ? (
            moments.map((moment, i) => {
              const styles = momentStyles(moment.type)
              const Icon = styles.icon
              const isWin = moment.type === 'win'
              const isMiss = moment.type === 'miss'
              return (
                <li
                  key={`${moment.label}-${i}`}
                  className={cn(
                    'rounded-r-lg rounded-l-none border border-[color:var(--line2)] border-l-[3px] p-4',
                    isWin && 'border-l-[color:var(--g)] bg-[color:var(--gt)]',
                    isMiss && 'border-l-[color:var(--r)] bg-[color:var(--rt)]',
                    !isWin && !isMiss && 'border-l-[color:var(--a)] bg-[color:var(--at)]',
                  )}
                >
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    {moment.timestampLabel ? (
                      <span className="font-mono text-sn-xs font-semibold text-[color:var(--t2)]">
                        {moment.timestampLabel}
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sn-xs font-bold uppercase tracking-wide',
                        styles.badge,
                      )}
                    >
                      <Icon className="size-3" aria-hidden />
                      {momentTypeLabel(moment.type)}
                    </span>
                  </div>
                    <h3 className="text-sn-sm font-medium text-[color:var(--t1)]">{moment.label}</h3>
                    <p className={cn('mt-1.5 text-sn-xs leading-relaxed', REPORT_BODY)}>
                      {moment.coaching_note || moment.quote}
                    </p>
                  </li>
                )
              })
            ) : (
              <li className={cn('rounded-lg border border-dashed border-[color:var(--line2)] px-4 py-10 text-center text-sn-sm', REPORT_MUTED)}>
                No key moments identified for this call.
              </li>
            )}
          </ul>
        </section>
      </div>

      {decliningPattern ? (
        <div className="flex flex-col gap-4 rounded-xl border border-[color:var(--ab)] bg-[color:var(--at)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-[color:var(--a)]" aria-hidden />
            <div>
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{decliningPattern.description}</p>
              <p className={cn('mt-1 text-sn-xs', REPORT_MUTED)}>{decliningPattern.reason}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {assignFlash ? (
              <span className="inline-flex items-center gap-1 text-sn-xs text-[color:var(--g)]">
                <Check className="size-3.5" aria-hidden />
                Assigned
              </span>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-9 rounded-lg border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)] hover:bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s2))]"
              disabled={assigning}
              onClick={() => void handleAssignCourse()}
            >
              {assigning ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <BookOpen className="mr-1.5 size-3.5" />}
              Assign course
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function TranscriptTabContent({ session }: { session: UnifiedSession }) {
  const repLabel = session.sales_rep_name?.split(' ')[0] || 'Rep'

  return (
    <CallTranscriptPanel
      session={session}
      variant="admin"
      repLabel={repLabel}
      embedded
      showLegend
    />
  )
}

function RepTrendsTabContent({ sessions, sessionId }: { sessions: UnifiedSession[]; sessionId: string }) {
  const charts = useMemo(() => repTrendCharts(sessions, sessionId), [sessions, sessionId])
  const hasHistory = charts.some((c) => c.trend.points.length > 0)

  if (!hasHistory) {
    return (
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col items-center px-6 py-14 text-center')}>
        <BarChart3 className="mb-3 size-8 text-[color:var(--t3)]" aria-hidden />
        <p className="text-sn-base font-medium text-[color:var(--t1)]">Not enough history yet</p>
        <p className={cn('mt-1 max-w-sm text-sn-sm', REPORT_MUTED)}>
          Complete a few more reviewed calls to see dimension trends.
        </p>
      </section>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {charts.map((chart) => {
        const max = Math.max(...chart.trend.points.map((p) => p.score), 1)
        const trendUp = chart.trend.trend === 'improving'
        const trendDown = chart.trend.trend === 'declining'
        const olderCount = chart.trend.points.filter((p) => !p.isCurrent).length

        return (
          <section key={chart.key} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-5 sm:p-6')}>
            <div className="mb-1 flex items-start justify-between gap-2">
              <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">{chart.label}</h3>
              <span
                className={cn(
                  'inline-flex items-center gap-1 text-sn-xs font-semibold',
                  trendUp && 'text-[color:var(--g)]',
                  trendDown && 'text-[color:var(--r)]',
                  !trendUp && !trendDown && 'text-[color:var(--t2)]',
                )}
              >
                {trendUp ? <TrendingUp className="size-3.5" /> : trendDown ? <TrendingDown className="size-3.5" /> : null}
                {trendUp ? '↑ improving' : trendDown ? '↓ declining' : trendLabel(chart.trend.trend)}
              </span>
            </div>
            <p className={cn('mb-4 text-sn-xs', REPORT_MUTED)}>{trendNote(chart.trend.trend)}</p>

            <div className="flex items-end justify-center gap-2" style={{ minHeight: '5.5rem' }}>
              {chart.trend.points.map((point, idx) => {
                let label: string
                if (point.isCurrent) {
                  label = 'Now'
                } else {
                  const olderIdx = chart.trend.points.slice(0, idx).filter((p) => !p.isCurrent).length
                  label = trendBarLabel(olderIdx, olderCount, false)
                }
                return (
                  <div key={point.sessionId} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      className={cn(
                        'w-full max-w-[2.5rem] rounded-t-sm border',
                        point.isCurrent ? 'border-transparent' : 'border-[color:var(--line2)]',
                      )}
                      style={{
                        height: `${Math.max(12, (point.score / max) * 56)}px`,
                        background: point.isCurrent ? chart.color : 'transparent',
                      }}
                    />
                    <span className="text-sn-xs font-bold tabular-nums text-[color:var(--t1)]">{point.score}</span>
                    <span className={cn('text-[9px] font-medium', REPORT_CAPTION)}>{label}</span>
                  </div>
                )
              })}
            </div>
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
        <h2 className="text-sn-base font-semibold text-[color:var(--t1)]">Team this week</h2>
        <span className={cn('rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-sn-xs font-semibold tabular-nums', REPORT_CAPTION)}>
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
                    ? 'bg-[color:var(--bt)]'
                    : 'hover:bg-[color:var(--s2)]/50',
                )}
              >
                <span
                  className={cn(
                    'inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sn-xs font-bold border',
                    callStatusBadgeClass(row.status),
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
                    <span className="text-sn-base font-semibold text-[color:var(--t1)]">{row.repName}</span>
                    {row.isCurrent ? (
                      <span className="rounded-full bg-[color:var(--blue)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                        Viewing
                      </span>
                    ) : null}
                  </span>
                  <span className={cn('mt-0.5 block truncate text-sn-xs', REPORT_MUTED)}>
                    {row.company} · {row.dealType}
                  </span>
                </span>

                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-right">
                    <span
                      className="block text-sn-lg font-bold tabular-nums leading-none"
                      style={{ color: managerScoreColor(row.score) }}
                    >
                      {row.score ?? '0'}
                    </span>
                    <span
                      className={cn(
                        'mt-1.5 inline-flex rounded-full border px-2 py-0.5 text-[9px] font-semibold',
                        callStatusBadgeClass(row.status),
                      )}
                    >
                      {callStatusLabel(row.status)}
                    </span>
                  </span>
                  {row.isCurrent ? (
                    <ArrowRight className="size-4 text-[color:var(--blue)]" aria-hidden />
                  ) : (
                    <ChevronRight
                      className="size-4 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--t2)]"
                      aria-hidden
                    />
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <Users className="mb-3 size-8 text-[color:var(--t3)]" aria-hidden />
          <p className="text-sn-base font-medium text-[color:var(--t1)]">No team calls this week</p>
          <p className={cn('mt-1 max-w-sm text-sn-sm', REPORT_MUTED)}>
            When reps complete calls, they&apos;ll appear here for quick comparison.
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
  const [flagBusy, setFlagBusy] = useState(false)

  const view = resolveCallCoachingReportView(session)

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
  const patternSummary = useMemo(() => resolvePatternSummary(session), [session])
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

  const metadataParts = [
    meta.company !== meta.clientName ? meta.company : null,
    meta.dealType,
    meta.when,
    meta.duration,
    meta.clientName,
  ].filter(Boolean)

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className={cn(ENTERPRISE_SURFACE_STATIC, 'p-6 sm:p-8')}>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span
              className={cn(
                'inline-flex size-12 shrink-0 items-center justify-center rounded-full border text-sn-base font-bold',
                callStatusBadgeClass(status),
              )}
            >
              {meta.initials}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sn-lg font-semibold tracking-[-0.02em] text-[color:var(--t1)]">{meta.repName}</h2>
                <span className={cn('rounded-full border px-2.5 py-0.5 text-sn-xs font-semibold', callStatusBadgeClass(status))}>
                  {callStatusLabel(status)}
                </span>
              </div>
              <p className={cn('mt-1.5 text-sn-base leading-relaxed', REPORT_BODY)}>{metadataParts.join(' · ')}</p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {!meta.repViewed ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-sn-xs text-[color:var(--t2)]">
                <EyeOff className="size-3.5" aria-hidden />
                Rep hasn&apos;t viewed
              </span>
            ) : null}
            <button
              type="button"
              disabled={flagBusy}
              onClick={() => void handleToggleFlag()}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sn-xs font-medium transition-colors',
                session.flagged_for_1on1
                  ? 'border-[color:var(--ab)] bg-[color:var(--at)] text-[color:var(--t1)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              {flagBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Flag className="size-3.5" />}
              {session.flagged_for_1on1 ? 'Flagged for 1:1' : 'Flag for 1:1'}
            </button>
          </div>
        </div>
      </section>

      {/* 4 stat cards */}
      <section
        aria-label="Call scores"
        className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
      >
        {statCards.map((card, index) => (
          <ManagerStatCard key={card.key} card={card} index={index} />
        ))}
      </section>

      {/* AI pattern summary */}
      {patternSummary ? <PatternSummaryBar summary={patternSummary} /> : null}

      {/* Tabs */}
      <div className="border-b border-[color:var(--line2)] pb-1">
        <PageSectionTabBar tabs={REVIEW_TABS} active={tab} onChange={setTab} ariaLabel="Manager call review sections" />
      </div>

      {tab === 'performance' ? <PerformanceTabContent session={session} repSessions={repSessions} /> : null}
      {tab === 'transcript' ? <TranscriptTabContent session={session} /> : null}
      {tab === 'trends' ? <RepTrendsTabContent sessions={repSessions} sessionId={session.id} /> : null}
      {tab === 'team' ? (
        <TeamWeekTabContent rows={teamRows} onSelect={(id) => router.push(`/home/call-insights/${id}`)} />
      ) : null}
    </div>
  )
}
