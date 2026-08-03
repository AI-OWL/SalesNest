import {
  normalizeCoachingScore,
  resolveCallCoachingReportView,
} from '@/features/call-capture/callCoachingAnalysis'
import type { CoachingReport, UnifiedSession } from '@/features/call-capture/sessionsApi'
import {
  buildImprovementPoints,
  formatCallDateTime,
  postCallReviewTitle,
  repInitials,
  resolveKeyMomentCards,
  resolvePerformanceDimensions,
  type ImprovementPoint,
  type KeyMomentCard,
  type PerformanceDimension,
  type PostCallDimensionKey,
} from '@/features/call-capture/postCallReviewData'
import {
  dealTypeLabel,
  repTrendCharts,
  SKILL_SHORT_LABELS,
  talkDistribution,
  trendBarLabel,
  type StatCardKpiTone,
  type StatCardModel,
} from '@/features/call-capture/adminPostCallReviewData'
import { callDurationLabel } from '@/features/call-capture/sessionUtils'

export { repTrendCharts, trendBarLabel, SKILL_SHORT_LABELS }

/** Rep view score thresholds: green >= 75, amber >= 55, red < 55. */
export function repScoreColor(score: number | null | undefined): string {
  if (score == null || Number.isNaN(score)) return 'var(--t2)'
  if (score >= 75) return 'var(--g)'
  if (score >= 55) return 'var(--a)'
  return 'var(--r)'
}

export function repScoreKpiTone(score: number | null | undefined): StatCardKpiTone {
  if (score == null || Number.isNaN(score)) return 'neutral'
  if (score >= 75) return 'up'
  if (score >= 55) return 'neutral'
  return 'down'
}

export function repScoreDeltaLabel(score: number | null | undefined): string {
  if (score == null || Number.isNaN(score)) return '·'
  if (score >= 75) return 'Strong'
  if (score >= 55) return 'Mixed'
  return 'Needs work'
}

export function talkRatioTone(repPct: number | null): StatCardKpiTone {
  if (repPct == null) return 'neutral'
  if (repPct > 70) return 'down'
  if (repPct > 60) return 'neutral'
  return 'up'
}

export function talkRatioDeltaLabel(repPct: number | null): string {
  if (repPct == null) return '·'
  if (repPct > 70) return 'Too high'
  if (repPct > 60) return 'A bit high'
  return 'Balanced'
}

export function talkRatioSubLabel(repPct: number | null): string {
  if (repPct == null) return 'Talk ratio unavailable'
  if (repPct > 70) return 'You spoke too much , leave more space'
  if (repPct > 60) return 'You spoke a bit too much'
  return 'Good balance of talk and listen'
}

export function talkRatioIconShellClass(repPct: number | null): string {
  if (repPct != null && repPct > 70) {
    return 'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_22%,var(--line2))]'
  }
  if (repPct != null && repPct > 60) {
    return 'bg-[color:color-mix(in_oklab,var(--a)_12%,var(--s2))] text-[color:var(--a)] ring-[color:color-mix(in_oklab,var(--a)_22%,var(--line2))]'
  }
  return 'bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s2))] text-[color:var(--g)] ring-[color:color-mix(in_oklab,var(--g)_22%,var(--line2))]'
}

function coachingReport(session: UnifiedSession): CoachingReport | null {
  return session.coaching_report ?? null
}

export function resolveRepSummary(session: UnifiedSession): string | null {
  const report = coachingReport(session)
  const fromReport = report?.rep_summary?.trim()
  if (fromReport) return fromReport

  const view = resolveCallCoachingReportView(session)
  if (!view) return null
  return view.rep.summary?.trim() || view.rep.headline?.trim() || null
}

export type RepImprovementItem = {
  title: string
  body: string
  skill: string
  skillKey: PostCallDimensionKey
  severity: 'high' | 'medium'
}

const SKILL_KEY_ALIASES: Record<string, PostCallDimensionKey> = {
  discovery: 'discovery',
  talk_ratio: 'talk_listen',
  talk_listen: 'talk_listen',
  objections: 'objection_handling',
  objection_handling: 'objection_handling',
  pitch: 'pitch_clarity',
  pitch_clarity: 'pitch_clarity',
  closing: 'closing',
  filler_words: 'filler_words',
}

function normSkillKey(skill?: string | null): PostCallDimensionKey {
  if (!skill) return 'discovery'
  const key = skill.toLowerCase().replace(/\s+/g, '_')
  return SKILL_KEY_ALIASES[key] ?? 'discovery'
}

function severityForSkill(key: PostCallDimensionKey, score?: number): 'high' | 'medium' {
  if (key === 'objection_handling' || (score != null && score < 55)) return 'high'
  if (key === 'closing') return 'medium'
  return score != null && score < 65 ? 'high' : 'medium'
}

export function resolveRepImprovements(
  session: UnifiedSession,
  dimensions: PerformanceDimension[],
): RepImprovementItem[] {
  const report = coachingReport(session)
  const fromReport = report?.improvements
  if (fromReport?.length) {
    return fromReport.slice(0, 3).map((item) => {
      const skillKey = normSkillKey(item.skill)
      const dim = dimensions.find((d) => d.key === skillKey)
      return {
        title: item.title,
        body: item.body,
        skill: item.skill || SKILL_SHORT_LABELS[skillKey],
        skillKey,
        severity: severityForSkill(skillKey, dim?.score),
      }
    })
  }

  const view = resolveCallCoachingReportView(session)
  if (!view) return []
  const points = buildImprovementPoints(session, view, dimensions)
  return points.map((p: ImprovementPoint) => ({
    title: p.title,
    body: `${p.explanation} ${p.alternative}`.trim(),
    skill: p.dimensionLabel,
    skillKey: p.dimensionKey,
    severity: severityForSkill(p.dimensionKey, dimensions.find((d) => d.key === p.dimensionKey)?.score),
  }))
}

export function resolveRecommendedCourse(session: UnifiedSession) {
  const course = coachingReport(session)?.recommended_course
  if (!course?.name?.trim()) return null
  return {
    name: course.name.trim(),
    durationMins: course.duration_mins ?? 25,
    hatchUrl: course.hatch_url?.trim() || null,
  }
}

export function skillsForRep(session: UnifiedSession): PerformanceDimension[] {
  const view = resolveCallCoachingReportView(session)
  if (!view) return []
  return resolvePerformanceDimensions(session, view)
}

export function keyMomentsForRep(session: UnifiedSession): KeyMomentCard[] {
  const view = resolveCallCoachingReportView(session)
  if (!view) return []
  return resolveKeyMomentCards(session, view)
}

export function repOverallScore(session: UnifiedSession): number | null {
  const view = resolveCallCoachingReportView(session)
  return normalizeCoachingScore(view?.rep.overall_score) ?? null
}

export type RepStatCardModel = StatCardModel & {
  cardType: 'skill' | 'talk_ratio'
  kpiTone: StatCardKpiTone
  deltaLabel: string
  iconShellClass: string
  valueDisplay: string
}

export function buildRepHeaderStatCards(session: UnifiedSession, dimensions: PerformanceDimension[]): RepStatCardModel[] {
  const sorted = [...dimensions].filter((d) => d.key !== 'talk_listen').sort((a, b) => a.score - b.score)
  const best = sorted[sorted.length - 1]
  const worst = sorted[0]
  const secondWorst = sorted[1] ?? sorted[0]
  const talk = talkDistribution(session)
  const talkPct = talk.repPct

  const cards: RepStatCardModel[] = []

  if (best) {
    cards.push({
      key: `best-${best.key}`,
      label: SKILL_SHORT_LABELS[best.key] ?? best.label,
      score: best.score,
      subLabel: 'Your best skill on this call',
      variant: 'good',
      skillKey: best.key,
      cardType: 'skill',
      kpiTone: repScoreKpiTone(best.score),
      deltaLabel: repScoreDeltaLabel(best.score),
      iconShellClass:
        'bg-[color:color-mix(in_oklab,var(--g)_12%,var(--s2))] text-[color:var(--g)] ring-[color:color-mix(in_oklab,var(--g)_22%,var(--line2))]',
      valueDisplay: String(best.score),
    })
  }

  cards.push({
    key: 'talk-ratio',
    label: 'Talk ratio',
    score: talkPct,
    subLabel: talkRatioSubLabel(talkPct),
    variant: talkPct != null && talkPct > 60 ? 'bad' : 'good',
    skillKey: 'talk_listen',
    cardType: 'talk_ratio',
    kpiTone: talkRatioTone(talkPct),
    deltaLabel: talkRatioDeltaLabel(talkPct),
    iconShellClass: talkRatioIconShellClass(talkPct),
    valueDisplay: talkPct != null ? `${talkPct}%` : '·',
  })

  if (worst) {
    cards.push({
      key: `worst-${worst.key}`,
      label: SKILL_SHORT_LABELS[worst.key] ?? worst.label,
      score: worst.score,
      subLabel: worst.score < 55 ? 'Needs urgent work' : 'Your biggest gap this call',
      variant: 'bad',
      skillKey: worst.key,
      cardType: 'skill',
      kpiTone: 'down',
      deltaLabel: worst.score < 55 ? 'At risk' : 'Low',
      iconShellClass:
        'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_22%,var(--line2))]',
      valueDisplay: String(worst.score),
    })
  }

  if (secondWorst && secondWorst.key !== worst?.key) {
    cards.push({
      key: `worst2-${secondWorst.key}`,
      label: SKILL_SHORT_LABELS[secondWorst.key] ?? secondWorst.label,
      score: secondWorst.score,
      subLabel: secondWorst.key === 'closing' ? 'No next step set' : 'Second area to focus on',
      variant: 'bad',
      skillKey: secondWorst.key,
      cardType: 'skill',
      kpiTone: 'down',
      deltaLabel: 'Low',
      iconShellClass:
        'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_22%,var(--line2))]',
      valueDisplay: String(secondWorst.score),
    })
  } else if (worst) {
    cards.push({
      key: 'worst2-fallback',
      label: 'Second focus area',
      score: worst.score,
      subLabel: 'Review your skill breakdown below',
      variant: 'bad',
      skillKey: worst.key,
      cardType: 'skill',
      kpiTone: 'down',
      deltaLabel: 'Low',
      iconShellClass:
        'bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s2))] text-[color:var(--r)] ring-[color:color-mix(in_oklab,var(--r)_22%,var(--line2))]',
      valueDisplay: String(worst.score),
    })
  }

  return cards.slice(0, 4)
}

export function repSessionHeaderMeta(session: UnifiedSession) {
  const clientName = session.client_name?.trim() || 'Client'
  return {
    initials: repInitials(session.sales_rep_name),
    company: postCallReviewTitle(session),
    clientName,
    dealType: dealTypeLabel(session),
    when: formatCallDateTime(session.started_at || session.ended_at),
    duration: callDurationLabel(session),
  }
}

export function repTrendCoachingNote(
  trend: 'improving' | 'declining' | 'stable' | 'inconsistent',
  decliningStreak?: number,
): string {
  if (trend === 'improving') return "Keep doing what you're doing"
  if (trend === 'declining') {
    if (decliningStreak && decliningStreak >= 3) return `${decliningStreak} calls in a row , this needs focus`
    return 'Trending down , worth extra practice'
  }
  if (trend === 'inconsistent') return 'Inconsistent , pick one habit to lock in'
  return 'Holding steady , small tweaks can unlock the next level'
}

export function skillTagClass(skillKey: PostCallDimensionKey, severity: 'high' | 'medium'): string {
  if (severity === 'high' || skillKey === 'objection_handling') {
    return 'bg-[color:var(--rt)] text-[color:var(--r)] border-[color:color-mix(in_oklab,var(--r)_28%,var(--line2))]'
  }
  return 'bg-[color:var(--at)] text-[color:var(--a)] border-[color:var(--ab)]'
}

export function improvementBorderClass(severity: 'high' | 'medium'): string {
  if (severity === 'high') return 'border-l-[color:var(--r)]'
  return 'border-l-[color:var(--a)]'
}
