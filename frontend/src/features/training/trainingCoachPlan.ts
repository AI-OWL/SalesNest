import type { TrainingCallCase } from '@/features/training/components/TrainingCaseSelector'
import type { CallDirection } from '@/features/training/components/CallDirectionSelector'
import type { DashboardSessionItem } from '@/features/training/DashboardRecentSessions'
import type { GamificationSummary } from '@/features/gamification/api'
import { inferHubFromScenarioTitle } from '@/features/training/inferHubFromScenarioTitle'

/** Applied once on the hub: optional industry/focus + always difficulty & direction when present. */
export interface TrainingHubCoachPreset {
  industryId?: string
  focusId?: string
  trainingPracticeCase: TrainingCallCase
  callPracticeDirection: CallDirection
}

export interface TrainingCoachPlan {
  headline: string
  subline: string
  metrics: { label: string; value: string; hint?: string }[]
  bullets: string[]
  coachPreset: TrainingHubCoachPreset | null
  /** Session to highlight for “finish scoring” or replay */
  prioritySessionId: string | null
  prioritySessionName: string | null
  /** True when we inferred industry/focus from weakest scenario title */
  seedFromWeakestTitle: boolean
}

function pickTrainingCase(avgScored: number, scoredCount: number): TrainingCallCase {
  if (scoredCount === 0) return 'typical'
  if (avgScored < 52) return 'worst_case'
  if (avgScored >= 82) return 'best_case'
  if (avgScored >= 68) return 'typical'
  return 'worst_case'
}

function pickCallDirection(sessions: DashboardSessionItem[]): CallDirection {
  const inboundHints = sessions.filter((s) =>
    /\binbound|they called|callback|returned your/i.test(s.name),
  ).length
  const outboundHints = sessions.filter((s) =>
    /\boutbound|cold|prospect answered/i.test(s.name),
  ).length
  if (inboundHints > outboundHints + 1) return 'inbound'
  return 'outbound'
}

export function buildTrainingCoachPlan(
  sessions: DashboardSessionItem[],
  summary: GamificationSummary | null,
  /** Org Training Hub slug from profile/DNA — title guesses must not override this. */
  profileHubId?: string | null,
): TrainingCoachPlan {
  const sorted = [...sessions].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  )
  const scored = sorted.filter((s) => s.score != null && s.score > 0)
  const unscored = sorted.filter((s) => s.score == null || s.score === 0)

  const avgFromRows =
    scored.length > 0
      ? Math.round(scored.reduce((a, s) => a + (s.score ?? 0), 0) / scored.length)
      : 0
  const avgScore = avgFromRows > 0 ? avgFromRows : Math.round(summary?.average_score ?? 0)

  const last5 = scored.slice(0, 5)
  const last5Avg =
    last5.length > 0
      ? Math.round(last5.reduce((a, s) => a + (s.score ?? 0), 0) / last5.length)
      : null

  const trend =
    last5Avg != null && avgScore > 0
      ? last5Avg > avgScore
        ? 'up'
        : last5Avg < avgScore
          ? 'down'
          : 'flat'
      : 'flat'

  const weakest = scored.reduce<{ id: string; name: string; score: number } | null>((acc, s) => {
    const sc = s.score ?? 0
    if (!acc || sc < acc.score) return { id: s.id, name: s.name, score: sc }
    return acc
  }, null)

  const titleGuess = weakest ? inferHubFromScenarioTitle(weakest.name) : null
  const profileHub = (profileHubId || '').trim().toLowerCase() || null
  // Only seed focus when the title guess matches the org vertical (or we have no profile yet).
  const hubGuess =
    titleGuess && (!profileHub || titleGuess.industryId === profileHub) ? titleGuess : null
  const seedFromWeakestTitle = hubGuess != null

  const trainingCase = pickTrainingCase(avgScore, scored.length)
  const callPracticeDirection = pickCallDirection(sorted.slice(0, 15))

  const coachPreset: TrainingHubCoachPreset | null =
    sorted.length > 0
      ? {
          ...(hubGuess ?? {}),
          trainingPracticeCase: trainingCase,
          callPracticeDirection,
        }
      : null

  const firstUnscored = unscored[0]

  const metrics: TrainingCoachPlan['metrics'] = [
    {
      label: 'Your avg (scored)',
      value: avgScore > 0 ? `${avgScore}%` : '0',
      hint: scored.length ? `${scored.length} scored` : 'Finish a full call',
    },
    {
      label: 'Momentum',
      value: last5Avg != null ? `${last5Avg}%` : '0',
      hint: 'Last up to 5 scored',
    },
    {
      label: 'Streak',
      value: summary?.streak_current != null ? `${summary.streak_current}d` : '0',
      hint: 'Login + scored practice',
    },
  ]

  let headline = 'Your Hatch coach is ready'
  let subline =
    'We read your last runs so you spend energy on reps, not decisions. Scroll to practice — filters match what you need next.'

  if (sorted.length === 0) {
    headline = 'Start your first scored practice'
    subline =
      'Pick any scenario below. One full voice run unlocks personalized difficulty and industry nudges next time.'
  } else if (unscored.length >= 2 && scored.length > 0) {
    headline = 'Close the loop on unscored calls'
    subline = `${unscored.length} recent sessions have no score yet — open one, finish the flow, and we can coach you precisely.`
  } else if (trend === 'up' && last5Avg != null) {
    headline = 'Momentum is building'
    subline = `Recent scored calls (${last5Avg}%) are ahead of your ${avgScore}% average. Add one more rep to lock it in.`
  } else if (trend === 'down' && last5Avg != null && avgScore > 0) {
    headline = 'Reset the trend'
    subline = `Last scored calls (${last5Avg}%) dipped below your ${avgScore}% mean — we bumped difficulty to match your growth edge.`
  } else if (weakest && avgScore > 0 && weakest.score < avgScore - 8) {
    headline = `Replay: ${weakest.name}`
    subline = seedFromWeakestTitle
      ? `Lowest recent score (${weakest.score}%). We pre-selected a matching focus inside your industry — run it again with the same persona.`
      : `Lowest recent score (${weakest.score}%). Open the report, then run another rep on the same scenario type below.`
  }

  const bullets: string[] = []
  if (firstUnscored) {
    bullets.push(
      `Finish scoring on “${firstUnscored.name}” so the model can compare talk tracks.`,
    )
  }
  if (weakest && scored.length >= 2) {
    bullets.push(
      `Weakest recent scored call: ${weakest.name} (${weakest.score}%) — one focused redo beats ten random drills.`,
    )
  }
  if (trainingCase === 'worst_case' && scored.length > 0) {
    bullets.push('Difficulty set to Worst case — enterprise red-team energy until your numbers lift.')
  } else if (trainingCase === 'best_case' && scored.length > 0) {
    bullets.push(
      'Difficulty set to Best case — polish discovery and structure on a more cooperative buyer.',
    )
  } else if (sorted.length > 0) {
    bullets.push('Typical difficulty keeps scenario realism aligned with your Company Information.')
  }
  if (summary?.best_score && summary.best_score > 0) {
    bullets.push(
      `Personal best on file: ${Math.round(summary.best_score)}% — open that report and copy what worked.`,
    )
  }
  if (bullets.length > 4) bullets.length = 4

  return {
    headline,
    subline,
    metrics,
    bullets,
    coachPreset,
    prioritySessionId: firstUnscored?.id ?? weakest?.id ?? sorted[0]?.id ?? null,
    prioritySessionName: firstUnscored?.name ?? weakest?.name ?? sorted[0]?.name ?? null,
    seedFromWeakestTitle,
  }
}
