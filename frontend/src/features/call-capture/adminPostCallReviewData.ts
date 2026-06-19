import {
  normalizeCoachingScore,
  resolveCallCoachingReportView,
} from '@/features/call-capture/callCoachingAnalysis'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import {
  buildDimensionTrends,
  dimensionScoreColor,
  formatCallDateTime,
  postCallReviewSubtitle,
  postCallReviewTitle,
  repInitials,
  resolveKeyMomentCards,
  resolvePerformanceDimensions,
  type PerformanceDimension,
  type PostCallDimensionKey,
} from '@/features/call-capture/postCallReviewData'
import { callDurationLabel } from '@/features/call-capture/sessionUtils'
import type { CoachingContext } from '@/features/call-capture/sessionsApi'

export type CallStatusTier = 'excellent' | 'strong' | 'needs_attention' | 'at_risk'

export type ScoreTone = 'good' | 'warn' | 'bad'

export function scoreTone(score: number | null | undefined): ScoreTone {
  if (score == null || Number.isNaN(score)) return 'warn'
  if (score >= 80) return 'good'
  if (score >= 60) return 'warn'
  return 'bad'
}

export function scoreToneTextClass(tone: ScoreTone): string {
  if (tone === 'good') return 'text-emerald-600 dark:text-emerald-400'
  if (tone === 'warn') return 'text-amber-600 dark:text-amber-400'
  return 'text-red-600 dark:text-red-400'
}

export function scoreToneBgClass(tone: ScoreTone): string {
  if (tone === 'good') return 'bg-emerald-500/10 border-emerald-500/25'
  if (tone === 'warn') return 'bg-amber-500/10 border-amber-500/25'
  return 'bg-red-500/10 border-red-500/25'
}

export function callStatusTier(score: number | null | undefined): CallStatusTier {
  if (score == null || Number.isNaN(score)) return 'needs_attention'
  if (score >= 85) return 'excellent'
  if (score >= 70) return 'strong'
  if (score >= 55) return 'needs_attention'
  return 'at_risk'
}

export function callStatusLabel(tier: CallStatusTier): string {
  const map: Record<CallStatusTier, string> = {
    excellent: 'Excellent',
    strong: 'Strong',
    needs_attention: 'Needs attention',
    at_risk: 'At risk',
  }
  return map[tier]
}

export function callStatusBadgeClass(tier: CallStatusTier): string {
  if (tier === 'excellent') return 'bg-emerald-500/12 text-emerald-700 border-emerald-500/30 dark:text-emerald-300'
  if (tier === 'strong') return 'bg-sky-500/12 text-sky-800 border-sky-500/30 dark:text-sky-200'
  if (tier === 'needs_attention') return 'bg-amber-500/12 text-amber-800 border-amber-500/30 dark:text-amber-200'
  return 'bg-red-500/12 text-red-700 border-red-500/30 dark:text-red-300'
}

export function dealTypeLabel(session: UnifiedSession): string {
  const topics = session.ai_analysis?.meeting_summary?.key_topics
  if (topics?.[0]) return topics[0]
  if (session.channel === 'pstn') return 'Phone call'
  if (session.channel === 'video') return 'Video meeting'
  return 'Sales call'
}

export type StatCardModel = {
  key: string
  label: string
  score: number | null
  subLabel: string
  tone: ScoreTone
}

function dimScore(dimensions: PerformanceDimension[], key: PostCallDimensionKey): number | null {
  return dimensions.find((d) => d.key === key)?.score ?? null
}

function dimInsight(dimensions: PerformanceDimension[], key: PostCallDimensionKey): string {
  const hit = dimensions.find((d) => d.key === key)
  if (hit?.insight) return hit.insight.length > 72 ? `${hit.insight.slice(0, 69).trimEnd()}…` : hit.insight
  return 'No signal on this call'
}

export function buildHeaderStatCards(session: UnifiedSession, dimensions: PerformanceDimension[]): StatCardModel[] {
  const view = resolveCallCoachingReportView(session)
  const overall =
    normalizeCoachingScore(session.manager_score) ??
    normalizeCoachingScore(view?.rep.overall_score) ??
    null

  const discovery = dimScore(dimensions, 'discovery')
  const objections = dimScore(dimensions, 'objection_handling')
  const talk = dimScore(dimensions, 'talk_listen')
  const closing = dimScore(dimensions, 'closing')

  return [
    {
      key: 'overall',
      label: 'Overall score',
      score: overall,
      subLabel: overall != null && overall >= 80 ? 'Strong call performance' : overall != null && overall >= 60 ? 'Mixed performance' : 'Priority coaching call',
      tone: scoreTone(overall),
    },
    {
      key: 'discovery',
      label: 'Discovery',
      score: discovery,
      subLabel: dimInsight(dimensions, 'discovery'),
      tone: scoreTone(discovery),
    },
    {
      key: 'objections',
      label: 'Objections',
      score: objections,
      subLabel: dimInsight(dimensions, 'objection_handling'),
      tone: scoreTone(objections),
    },
    {
      key: 'talk',
      label: 'Talk ratio',
      score: talk,
      subLabel: dimInsight(dimensions, 'talk_listen'),
      tone: scoreTone(talk),
    },
    {
      key: 'closing',
      label: 'Closing',
      score: closing,
      subLabel: dimInsight(dimensions, 'closing'),
      tone: scoreTone(closing),
    },
  ]
}

export type TeamWeekRow = {
  sessionId: string
  repId: string
  repName: string
  company: string
  dealType: string
  score: number | null
  status: CallStatusTier
  isCurrent: boolean
  when: string
}

export function buildTeamWeekRows(
  sessions: UnifiedSession[],
  currentSessionId: string,
): TeamWeekRow[] {
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000

  return sessions
    .filter((s) => {
      const iso = s.started_at || s.ended_at
      if (!iso) return false
      const t = new Date(iso).getTime()
      return !Number.isNaN(t) && t >= weekAgo && resolveCallCoachingReportView(s)
    })
    .map((s) => {
      const view = resolveCallCoachingReportView(s)!
      const score =
        normalizeCoachingScore(s.manager_score) ??
        normalizeCoachingScore(view.rep.overall_score)
      return {
        sessionId: s.id,
        repId: s.sales_rep_id,
        repName: s.sales_rep_name || 'Sales rep',
        company: postCallReviewTitle(s),
        dealType: dealTypeLabel(s),
        score,
        status: callStatusTier(score),
        isCurrent: s.id === currentSessionId,
        when: formatCallDateTime(s.started_at || s.ended_at),
      }
    })
    .sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1
      return a.repName.localeCompare(b.repName)
    })
}

export function buildVsTeamRows(
  teamContext: CoachingContext | null,
): Array<{ key: string; label: string; repAvg: number; teamAvg: number }> {
  if (!teamContext) return []
  return teamContext.team_dimensions.map((row) => ({
    key: row.key,
    label: row.label,
    repAvg: row.rep_average ?? 0,
    teamAvg: row.team_average ?? 0,
  }))
}

export const REP_TREND_SKILLS: Array<{ key: PostCallDimensionKey; label: string; color: string }> = [
  { key: 'discovery', label: 'Discovery', color: 'var(--blue)' },
  { key: 'pitch_clarity', label: 'Pitch clarity', color: '#8b5cf6' },
  { key: 'objection_handling', label: 'Objection handling', color: '#f59e0b' },
  { key: 'closing', label: 'Closing', color: '#10b981' },
]

export function sessionHeaderMeta(session: UnifiedSession) {
  return {
    repName: session.sales_rep_name || 'Sales rep',
    initials: repInitials(session.sales_rep_name),
    company: postCallReviewTitle(session),
    dealType: dealTypeLabel(session),
    when: formatCallDateTime(session.started_at || session.ended_at),
    duration: callDurationLabel(session),
    subtitle: postCallReviewSubtitle(session),
    repViewed: Boolean(session.rep_viewed_at),
  }
}

export function effectiveOverallScore(session: UnifiedSession): number | null {
  const view = resolveCallCoachingReportView(session)
  return (
    normalizeCoachingScore(session.manager_score) ??
    normalizeCoachingScore(view?.rep.overall_score) ??
    null
  )
}

export function repTrendCharts(sessions: UnifiedSession[], currentSessionId: string) {
  const allTrends = buildDimensionTrends(sessions, currentSessionId)
  return REP_TREND_SKILLS.map((skill) => {
    const trend = allTrends.find((t) => t.key === skill.key)
    return { ...skill, trend: trend ?? { key: skill.key, label: skill.label, points: [], trend: 'stable' as const } }
  })
}

export function keyMomentsForAdmin(session: UnifiedSession) {
  const view = resolveCallCoachingReportView(session)
  if (!view) return []
  return resolveKeyMomentCards(session, view)
}

export function skillsForAdmin(session: UnifiedSession) {
  const view = resolveCallCoachingReportView(session)
  if (!view) return []
  return resolvePerformanceDimensions(session, view)
}

export { dimensionScoreColor }
