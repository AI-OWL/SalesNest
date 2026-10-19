import type { LucideIcon } from 'lucide-react'
import {
  MessageSquareWarning,
  Mic,
  Search,
  Sparkles,
  Target,
  Volume2,
} from 'lucide-react'
import {
  normalizeCoachingScore,
  resolveCallCoachingReportView,
  transcriptTalkStats,
} from '@/features/call-capture/callCoachingAnalysis'
import type { UnifiedSession } from '@/features/call-capture/sessionsApi'
import {
  buildDimensionTrends,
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
import type { MetricExplain } from '@/components/ui/metric-detail-panel'

export type CallStatusTier = 'excellent' | 'strong' | 'needs_attention' | 'at_risk'

export type ScoreTone = 'good' | 'warn' | 'bad'

/** Score color aligned with call coaching / workspace tokens. */
export function managerScoreColor(score: number | null | undefined): string {
  if (score == null || Number.isNaN(score)) return 'var(--t2)'
  if (score >= 80) return 'var(--g)'
  if (score >= 60) return 'var(--a)'
  return 'var(--r)'
}

export function scoreTone(score: number | null | undefined): ScoreTone {
  if (score == null || Number.isNaN(score)) return 'warn'
  if (score >= 80) return 'good'
  if (score >= 60) return 'warn'
  return 'bad'
}

export function scoreToneTextClass(tone: ScoreTone): string {
  if (tone === 'good') return 'text-[color:var(--g)]'
  if (tone === 'warn') return 'text-[color:var(--a)]'
  return 'text-[color:var(--r)]'
}

export function scoreToneSurfaceClass(tone: ScoreTone): string {
  if (tone === 'good') return 'border-[color:var(--gb)] bg-[color:var(--gt)]'
  if (tone === 'warn') return 'border-[color:var(--ab)] bg-[color:var(--at)]'
  return 'border-[color:color-mix(in_oklab,var(--r)_28%,var(--line2))] bg-[color:var(--rt)]'
}

export function callStatusTier(score: number | null | undefined): CallStatusTier {
  if (score == null || Number.isNaN(score)) return 'needs_attention'
  if (score >= 80) return 'excellent'
  if (score >= 65) return 'strong'
  if (score >= 50) return 'needs_attention'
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
  if (tier === 'excellent') return 'bg-[color:var(--gt)] text-[color:var(--g)] border-[color:var(--gb)]'
  if (tier === 'strong') return 'bg-[color:var(--gt)] text-[color:var(--g)] border-[color:var(--gb)]'
  if (tier === 'needs_attention') return 'bg-[color:var(--at)] text-[color:var(--a)] border-[color:var(--ab)]'
  return 'bg-[color:var(--rt)] text-[color:var(--r)] border-[color:color-mix(in_oklab,var(--r)_28%,var(--line2))]'
}

export function dealTypeLabel(session: UnifiedSession): string {
  const topics = session.ai_analysis?.meeting_summary?.key_topics
  if (topics?.[0]) return topics[0]
  if (session.channel === 'pstn') return 'Phone call'
  if (session.channel === 'video') return 'Video meeting'
  return 'Sales call'
}

export const SKILL_SHORT_LABELS: Record<PostCallDimensionKey, string> = {
  discovery: 'Discovery',
  talk_listen: 'Talk ratio',
  objection_handling: 'Objections',
  pitch_clarity: 'Pitch clarity',
  closing: 'Closing',
  filler_words: 'Filler words',
}

export const SKILL_ICONS: Record<PostCallDimensionKey, LucideIcon> = {
  discovery: Search,
  talk_listen: Mic,
  objection_handling: MessageSquareWarning,
  pitch_clarity: Sparkles,
  closing: Target,
  filler_words: Volume2,
}

/** Distinct accent per skill dimension (icons, trend charts). */
export const SKILL_ACCENT_COLORS: Record<PostCallDimensionKey, string> = {
  discovery: 'var(--blue)',
  talk_listen: 'var(--pu)',
  objection_handling: 'var(--r)',
  pitch_clarity: 'color-mix(in oklab, var(--pu) 62%, var(--blue))',
  closing: 'var(--g)',
  filler_words: 'color-mix(in oklab, var(--blue) 48%, var(--g))',
}

export const SKILL_ICON_SHELL_CLASS: Record<PostCallDimensionKey, string> = {
  discovery:
    'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)] ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]',
  talk_listen:
    'bg-[color:color-mix(in_oklab,var(--pu)_12%,var(--s2))] text-[color:var(--pu)] ring-[color:color-mix(in_oklab,var(--pu)_22%,var(--line2))]',
  objection_handling:
    'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_22%,var(--line2))]',
  pitch_clarity:
    'bg-[color:color-mix(in_oklab,var(--pu)_10%,var(--blue)_6%,var(--s2))] text-[color:color-mix(in_oklab,var(--pu)_62%,var(--blue))] ring-[color:color-mix(in_oklab,var(--pu)_18%,var(--line2))]',
  closing:
    'bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s2))] text-[color:var(--g)] ring-[color:color-mix(in_oklab,var(--g)_22%,var(--line2))]',
  filler_words:
    'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--g)_8%,var(--s2))] text-[color:color-mix(in_oklab,var(--blue)_48%,var(--g))] ring-[color:color-mix(in_oklab,var(--g)_16%,var(--line2))]',
}

const OVERALL_ICON_SHELL_CLASS =
  'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)] ring-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))]'

export function skillIconShellClass(skillKey?: PostCallDimensionKey): string {
  if (!skillKey) return OVERALL_ICON_SHELL_CLASS
  return SKILL_ICON_SHELL_CLASS[skillKey]
}

/** Skill row bar + score — green / blue / red (no amber). */
export function skillRowScoreColor(score: number | null | undefined): string {
  if (score == null || Number.isNaN(score)) return 'var(--t2)'
  if (score >= 80) return 'var(--g)'
  if (score >= 60) return 'var(--blue)'
  return 'var(--r)'
}

export function skillAccentStyle(skillKey: PostCallDimensionKey): {
  color: string
  background: string
} {
  const accent = SKILL_ACCENT_COLORS[skillKey]
  return {
    color: accent,
    background: `color-mix(in oklab, ${accent} 14%, var(--s2))`,
  }
}

export type StatCardVariant = 'neutral' | 'bad' | 'good'

export type StatCardKpiTone = 'up' | 'down' | 'neutral'

export type StatCardModel = {
  key: string
  label: string
  score: number | null
  subLabel: string
  variant: StatCardVariant
  skillKey?: PostCallDimensionKey
}

const SKILL_MEANING: Record<PostCallDimensionKey, string> = {
  discovery: 'How well the rep asked questions to uncover what the buyer needs.',
  talk_listen: 'How talk time was split between the rep and the buyer.',
  objection_handling: 'How well pushback was acknowledged and answered.',
  pitch_clarity: 'How clearly the product and its value were explained.',
  closing: 'How well the rep asked for a next step or commitment.',
  filler_words: 'How cleanly the rep spoke, with few fillers like “um” or “like”.',
}

/** Side-panel copy for a post-call stat card. */
export function callStatExplain(card: StatCardModel & { cardType?: string }): MetricExplain {
  if (card.cardType === 'talk_ratio') {
    return {
      meaning: 'How much of the call the rep was talking. The rest was the buyer.',
      calculation: 'Measured from the transcript. Reps who listen more usually run better discovery.',
    }
  }
  return {
    meaning: card.skillKey ? SKILL_MEANING[card.skillKey] : card.subLabel || 'Overall score for this call.',
    calculation: 'Scored out of 100 by AI from the call transcript. 65 and up is strong, 50–64 is okay, under 50 needs work.',
  }
}

/** Green up / red down pill tone for workspace KPI cards. */
export function statCardKpiTone(score: number | null | undefined, variant: StatCardVariant): StatCardKpiTone {
  if (variant === 'good') return 'up'
  if (variant === 'bad') return 'down'
  if (score == null || Number.isNaN(score)) return 'neutral'
  if (score >= 65) return 'up'
  if (score >= 50) return 'neutral'
  return 'down'
}

export function statCardDeltaLabel(score: number | null | undefined, variant: StatCardVariant): string {
  if (variant === 'good') return 'Strong'
  if (variant === 'bad') {
    if (score != null && score < 50) return 'At risk'
    return 'Low'
  }
  if (score == null || Number.isNaN(score)) return '0'
  if (score >= 80) return 'Excellent'
  if (score >= 65) return 'Strong'
  if (score >= 50) return 'Mixed'
  return 'At risk'
}

export function statCardIconShellClass(variant: StatCardVariant, skillKey?: PostCallDimensionKey): string {
  if (skillKey) return skillIconShellClass(skillKey)
  if (variant === 'good') {
    return 'bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s2))] text-[color:var(--g)] ring-[color:color-mix(in_oklab,var(--g)_25%,var(--line2))]'
  }
  if (variant === 'bad') {
    return 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_25%,var(--line2))]'
  }
  return OVERALL_ICON_SHELL_CLASS
}

function truncateInsight(text: string, max = 72): string {
  if (text.length <= max) return text
  return `${text.slice(0, max - 1).trimEnd()}…`
}

export function buildHeaderStatCards(session: UnifiedSession, dimensions: PerformanceDimension[]): StatCardModel[] {
  const overall = effectiveOverallScore(session)
  const sorted = [...dimensions].sort((a, b) => a.score - b.score)
  const worst = sorted[0]
  const secondWorst = sorted[1] ?? sorted[0]
  const best = sorted[sorted.length - 1]

  const overallSub =
    overall != null && overall >= 75
      ? 'Strong call performance'
      : overall != null && overall >= 55
        ? 'Mixed performance on this call'
        : 'Priority coaching call'

  const cards: StatCardModel[] = [
    {
      key: 'overall',
      label: 'Overall score',
      score: overall,
      subLabel: overallSub,
      variant: 'neutral',
    },
  ]

  if (worst) {
    cards.push({
      key: `worst-${worst.key}`,
      label: SKILL_SHORT_LABELS[worst.key] ?? worst.label,
      score: worst.score,
      subLabel: truncateInsight(worst.insight || 'Lowest dimension on this call'),
      variant: 'bad',
      skillKey: worst.key,
    })
  }

  if (secondWorst && secondWorst.key !== worst?.key) {
    cards.push({
      key: `worst2-${secondWorst.key}`,
      label: SKILL_SHORT_LABELS[secondWorst.key] ?? secondWorst.label,
      score: secondWorst.score,
      subLabel: truncateInsight(secondWorst.insight || 'Second-lowest dimension'),
      variant: 'bad',
      skillKey: secondWorst.key,
    })
  } else if (worst) {
    cards.push({
      key: `worst2-fallback`,
      label: 'Second focus area',
      score: worst.score,
      subLabel: 'Review skill breakdown for additional gaps',
      variant: 'bad',
      skillKey: worst.key,
    })
  }

  if (best) {
    cards.push({
      key: `best-${best.key}`,
      label: SKILL_SHORT_LABELS[best.key] ?? best.label,
      score: best.score,
      subLabel: truncateInsight(best.insight || 'Strongest dimension on this call'),
      variant: 'good',
      skillKey: best.key,
    })
  }

  return cards.slice(0, 4)
}

export function resolvePatternSummary(session: UnifiedSession): string | null {
  const ai = session.ai_analysis
  const coachingReport = (session as UnifiedSession & { coaching_report?: { summary?: string } }).coaching_report
  const text =
    coachingReport?.summary?.trim() ||
    ai?.admin_coaching?.summary?.trim() ||
    ai?.admin_coaching?.deal_read?.trim() ||
    null
  return text || null
}

export type DecliningPattern = {
  skillKey: PostCallDimensionKey
  skillLabel: string
  description: string
  reason: string
}

export function detectDecliningPattern(
  sessions: UnifiedSession[],
  currentSessionId: string,
): DecliningPattern | null {
  const trends = buildDimensionTrends(sessions, currentSessionId)
  for (const row of trends) {
    if (row.points.length < 3) continue
    const scores = row.points.map((p) => p.score)
    let consecutiveDeclines = 0
    for (let i = 1; i < scores.length; i++) {
      if (scores[i] < scores[i - 1]) consecutiveDeclines += 1
      else consecutiveDeclines = 0
    }
    const decliningTrend = row.trend === 'declining'
    if (consecutiveDeclines >= 2 || (decliningTrend && row.points.length >= 3)) {
      return {
        skillKey: row.key,
        skillLabel: SKILL_SHORT_LABELS[row.key] ?? row.label,
        description: `${SKILL_SHORT_LABELS[row.key] ?? row.label} has declined across the last ${row.points.length} reviewed calls.`,
        reason: `Scores moved from ${scores[0]} to ${scores[scores.length - 1]} — consider targeted coaching.`,
      }
    }
  }
  return null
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
  { key: 'discovery', label: 'Discovery', color: SKILL_ACCENT_COLORS.discovery },
  { key: 'pitch_clarity', label: 'Pitch clarity', color: SKILL_ACCENT_COLORS.pitch_clarity },
  { key: 'objection_handling', label: 'Objection handling', color: SKILL_ACCENT_COLORS.objection_handling },
  { key: 'closing', label: 'Closing', color: SKILL_ACCENT_COLORS.closing },
]

export function sessionHeaderMeta(session: UnifiedSession) {
  const clientName = session.client_name?.trim() || null
  return {
    repName: session.sales_rep_name || 'Sales rep',
    initials: repInitials(session.sales_rep_name),
    company: postCallReviewTitle(session),
    clientName,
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

export function talkDistribution(session: UnifiedSession) {
  const view = resolveCallCoachingReportView(session)
  if (!view) return { repPct: null as number | null, clientPct: null as number | null }
  const talk = transcriptTalkStats(session, {
    repName: view.repName,
    repSpeakerLabels: view.repSpeakerLabels,
  })
  const repPct = talk.talkPercent
  const clientPct = repPct != null ? Math.max(0, 100 - repPct) : null
  return { repPct, clientPct }
}

export function trendBarLabel(index: number, total: number, isCurrent: boolean): string {
  if (isCurrent) return 'Now'
  const olderTotal = total - 1
  if (olderTotal <= 0) return 'C1'
  const olderIndex = index
  return `C${olderIndex + 1}`
}

export function trendNote(trend: 'improving' | 'declining' | 'stable' | 'inconsistent'): string {
  if (trend === 'improving') return 'Trending up over recent calls'
  if (trend === 'declining') return 'Trending down — worth a 1:1 focus'
  if (trend === 'inconsistent') return 'Inconsistent across recent calls'
  return 'Holding steady across recent calls'
}
