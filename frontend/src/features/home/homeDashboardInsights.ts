import type { SkillSnapshot } from '@/components/analytics/SkillRadar'
import type { DashboardSessionItem } from '@/features/training/DashboardRecentSessions'
import { humanizeDisplayText } from '@/lib/copy/humanize'

const AXIS_LABELS: Record<keyof Omit<SkillSnapshot, 'calls_analyzed' | 'computed_at'>, string> = {
  empathy: 'Empathy',
  confidence: 'Confidence',
  objection_handling: 'Objection handling',
  clarity: 'Clarity',
  pacing: 'Pacing',
  active_listening: 'Active listening',
  closing: 'Closing',
  rapport: 'Rapport',
}

export type InsightTone = 'positive' | 'advisory' | 'neutral'

export interface DashboardInsightLine {
  kind: InsightTone
  bold: string
  text: string
}

export interface WeakestSkillInfo {
  key: keyof typeof AXIS_LABELS
  label: string
  value: number
}

export function getWeakestSkill(snapshot: SkillSnapshot | undefined | null): WeakestSkillInfo | null {
  if (!snapshot) return null
  let min = 101
  let minKey: keyof typeof AXIS_LABELS = 'empathy'
  ;(Object.keys(AXIS_LABELS) as Array<keyof typeof AXIS_LABELS>).forEach((k) => {
    const v = snapshot[k]
    if (typeof v === 'number' && v < min) {
      min = v
      minKey = k
    }
  })
  if (min > 100) return null
  return { key: minKey, label: AXIS_LABELS[minKey], value: Math.round(min) }
}

function streakMultiplierLabel(streak: number): string {
  if (streak >= 7) return '2×'
  if (streak > 0) return '1.5×'
  return '1×'
}

function recentScoreTrend(recent: DashboardSessionItem[]): 'up' | 'down' | 'flat' | null {
  const scored = recent.filter((s) => s.score != null && s.score > 0).slice(0, 2)
  if (scored.length < 2) return null
  const [a, b] = scored
  const d = (a.score ?? 0) - (b.score ?? 0)
  if (Math.abs(d) < 2) return 'flat'
  return d > 0 ? 'up' : 'down'
}

export interface CoachingBrief {
  headline: string
  subhead: string
  bullets: DashboardInsightLine[]
}

export function buildDashboardCoachingBrief(params: {
  callsAnalyzed: number
  skillAverage: number
  weakest: WeakestSkillInfo | null
  totalSessions: number
  avgScore: number
  rank: number
  streak: number
  recentSessions: DashboardSessionItem[]
}): CoachingBrief {
  const { callsAnalyzed, skillAverage, weakest, totalSessions, avgScore, rank, streak, recentSessions } = params
  const trend = recentScoreTrend(recentSessions)

  let headline: string
  let subhead: string

  if (callsAnalyzed === 0 || totalSessions < 1) {
    headline = 'Your AI coaching layer is live , one scored call unlocks the full picture'
    subhead =
      'We will pinpoint weakest skills, tailor drills, and stack XP , start with any practice scenario or a lead you already imported.'
  } else if (weakest && weakest.value < 45) {
    headline = `${weakest.label} is the fastest win on your profile right now`
    subhead = `At ~${weakest.value}% on that axis, short targeted reps beat random practice. Pair radar work with objection drills in Training Hub.`
  } else if (avgScore > 0 && avgScore < 55) {
    headline = 'Volume with intent beats more guessing , anchor every rep to one skill'
    subhead = `Your blended average is ~${Math.round(avgScore)}%. Stack short sessions, review scores, and let the model tighten the next focus area automatically.`
  } else {
    headline = 'Strong baseline , protect streaks and rotate personas so skills stay honest'
    subhead =
      skillAverage > 0
        ? `Skill composite around ${skillAverage}% , keep mixing AI scenarios with real leads so strengths generalize.`
        : 'Keep logging scored calls so the radar stays calibrated to how you actually sell.'
  }

  const bullets: DashboardInsightLine[] = []

  if (totalSessions < 3) {
    bullets.push({
      kind: 'advisory',
      bold: `${3 - totalSessions} more scored sessions`,
      text: 'until your eight-axis profile fully stabilizes , variety of scenarios helps.',
    })
  }

  if (weakest && callsAnalyzed > 0) {
    bullets.push({
      kind: 'advisory',
      bold: `Drill: ${weakest.label}`,
      text:
        weakest.key === 'objection_handling'
          ? 'Run a session that forces price or timing pushback , pause, label, then answer.'
          : weakest.key === 'closing'
            ? 'End each practice with a clear next step ask, even if the bot hesitates.'
            : weakest.key === 'active_listening'
              ? 'Echo one fact back before your next point , builds trust fast on voice.'
              : `Next rep: one micro-goal tied to ${weakest.label.toLowerCase()} only.`,
    })
  }

  if (trend === 'up') {
    bullets.push({
      kind: 'positive',
      bold: 'Momentum',
      text: 'Latest scores ticked up , keep the same prep ritual for the next session.',
    })
  } else if (trend === 'down') {
    bullets.push({
      kind: 'advisory',
      bold: 'Recalibrate',
      text: 'Last sessions cooled slightly , shorten calls, slow pacing, and re-check objections.',
    })
  }

  if (streak > 0) {
    bullets.push({
      kind: 'positive',
      bold: `${streak}-day streak`,
      text: `Roughly ${streakMultiplierLabel(streak)} XP momentum today , don’t leave it on the table.`,
    })
  }

  if (rank > 5 && rank > 0) {
    bullets.push({
      kind: 'advisory',
      bold: `#${rank} on the board`,
      text: 'Higher scored calls and daily challenge completions move XP fastest per minute.',
    })
  } else if (rank === 1 && totalSessions > 0) {
    bullets.push({
      kind: 'positive',
      bold: 'You’re leading',
      text: 'Defend the top with consistent scored practice , quiet weeks let the pack close in.',
    })
  }

  if (avgScore > 0 && avgScore < 60 && bullets.length < 5) {
    bullets.push({
      kind: 'advisory',
      bold: `~${Math.round(avgScore)}% average`,
      text: 'Objection and closing scores often drag the mean , use the skill check report for proof.',
    })
  }

  if (bullets.length === 0) {
    bullets.push({
      kind: 'neutral',
      bold: 'Daily challenge',
      text: 'is available , bonus XP and a focused scenario beat unfocused grinding.',
    })
  }

  return {
    headline: humanizeDisplayText(headline),
    subhead: humanizeDisplayText(subhead),
    bullets: bullets.slice(0, 5).map((b) => ({
      ...b,
      bold: humanizeDisplayText(b.bold),
      text: humanizeDisplayText(b.text),
    })),
  }
}
