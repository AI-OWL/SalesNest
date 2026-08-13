/**
 * XP + streak are defined server-side and read through one client SSOT.
 *
 * Definitions (server):
 * - XP: sum of `xp_events` → `user_gamification.xp_total` (login + scored training).
 * - Streak: consecutive UTC days with training XP and/or Hatch module progress
 *   (`sync_voice_practice_streak`) — login alone does not extend the streak.
 *
 * Client SSOT: Zustand `useGamificationStore.summary` from
 * `POST /api/gamification/login` or `GET /api/gamification/me`.
 * Training-dashboard gamification is a cache hint only — never preferred when it
 * would regress XP/streak below the store.
 */
import type { GamificationSummary } from '@/features/gamification/api';

type GamificationLike = Partial<GamificationSummary> | null | undefined;

function xpOf(s: GamificationLike): number {
  return typeof s?.xp_total === 'number' && Number.isFinite(s.xp_total) ? s.xp_total : 0;
}

function streakOf(s: GamificationLike): number {
  return typeof s?.streak_current === 'number' && Number.isFinite(s.streak_current)
    ? s.streak_current
    : 0;
}

/**
 * Merge store (primary) with an optional secondary payload (e.g. training dashboard).
 * Never lets a zero / lower secondary wipe a higher known XP or streak.
 */
export function pickAuthoritativeGamification(
  primary: GamificationLike,
  secondary?: GamificationLike,
): GamificationSummary | null {
  if (!primary && !secondary) return null;
  if (!primary) return (secondary as GamificationSummary) ?? null;
  if (!secondary) return primary as GamificationSummary;

  const pXp = xpOf(primary);
  const sXp = xpOf(secondary);
  const pStreak = streakOf(primary);
  const sStreak = streakOf(secondary);

  // Secondary must not regress XP (the 1000 → 0 bug).
  if (sXp < pXp) {
    return {
      ...(primary as GamificationSummary),
      streak_current: Math.max(pStreak, sStreak),
      streak_ends_at: secondary.streak_ends_at ?? primary.streak_ends_at ?? null,
    };
  }

  return {
    ...(primary as GamificationSummary),
    ...secondary,
    xp_total: Math.max(pXp, sXp),
    streak_current: Math.max(pStreak, sStreak),
    streak_ends_at: secondary.streak_ends_at ?? primary.streak_ends_at ?? null,
  } as GamificationSummary;
}

/** Reject store writes that would wipe known XP with a failed/partial zero payload. */
export function shouldAcceptGamificationSummary(
  previous: GamificationLike,
  next: GamificationLike,
): boolean {
  if (!next) return false;
  if (!previous) return true;
  const prevXp = xpOf(previous);
  const nextXp = xpOf(next);
  // Allow equal or higher XP; allow lower only if previous was already 0 (new user churn).
  if (nextXp < prevXp && prevXp > 0) return false;
  return true;
}
