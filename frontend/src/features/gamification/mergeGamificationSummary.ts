import type { GamificationSummary } from '@/features/gamification/api'

type SummaryLike = Partial<GamificationSummary> | null | undefined

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/**
 * Merge XP payloads from login, /me, and the training dashboard.
 * A later empty/zero payload must not replace a known lifetime total.
 */
export function mergeGamificationSummary(
  primary: SummaryLike,
  fallback: SummaryLike,
): GamificationSummary | null {
  if (!primary && !fallback) return null
  if (!primary) return fallback as GamificationSummary
  if (!fallback) return primary as GamificationSummary

  const xp = Math.max(num(primary.xp_total), num(fallback.xp_total))
  const streak = Math.max(num(primary.streak_current), num(fallback.streak_current))
  const richer =
    num(primary.xp_total) >= num(fallback.xp_total) ? primary : fallback

  return {
    ...(fallback as GamificationSummary),
    ...(primary as GamificationSummary),
    ...richer,
    xp_total: xp,
    streak_current: streak,
    streak_longest: Math.max(num(primary.streak_longest), num(fallback.streak_longest)),
    total_sessions: Math.max(num(primary.total_sessions), num(fallback.total_sessions)),
    best_score: Math.max(num(primary.best_score), num(fallback.best_score)),
  }
}
