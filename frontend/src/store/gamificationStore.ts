import { create } from "zustand"
import { gamificationApi, type GamificationSummary, type AchievementItem, type LeaderboardEntry, type XpTimeseriesPoint } from "@/features/gamification/api"
import { shouldAcceptGamificationSummary } from "@/features/gamification/pickAuthoritativeGamification"
import { invalidateTrainingDashboard } from "@/features/training/dashboardQuery"
import { useAuthStore } from "@/store/authStore"

/**
 * Client SSOT for XP + streak.
 *
 * Server definitions:
 * - XP = ledger sum in `xp_events` → `user_gamification.xp_total`
 * - Streak = consecutive UTC trained days (scored practice and/or Hatch progress)
 *
 * Populated only from `/api/gamification/login` and `/api/gamification/me`.
 * Never accept a payload that regresses XP below a known positive total.
 */

const logger = {
  warn: (_msg: string, ..._args: unknown[]) => {},
  error: (msg: string, ...args: unknown[]) => {
    if (typeof window !== 'undefined' && process.env.NODE_ENV === 'development') {
      console.error(`[GamificationStore] ${msg}`, ...args);
    }
  },
  info: (_msg: string, ..._args: unknown[]) => {},
}

interface XPNotification {
  id: string
  xp: number
  reason?: string
}

interface GamificationState {
  summary: GamificationSummary | null
  previousSummary: GamificationSummary | null
  xpSeries: XpTimeseriesPoint[]
  achievements: AchievementItem[]
  leaderboard: LeaderboardEntry[]

  loading: boolean
  initialized: boolean
  error: string | null
  
  // XP Notifications
  xpNotifications: XPNotification[]
  addXPNotification: (xp: number, reason?: string) => void
  removeXPNotification: (id: string) => void

  // Streak Animation
  streakAnimation: { days: number; previousDays: number } | null
  showStreakAnimation: (days: number, previousDays: number) => void
  clearStreakAnimation: () => void

  initialize: () => Promise<void>
  refresh: () => Promise<void>
  refreshLeaderboard: () => Promise<void>
  refreshAchievements: () => Promise<void>
  reset: () => void
}

function applySummary(
  previous: GamificationSummary | null,
  next: GamificationSummary | null,
): GamificationSummary | null {
  if (!next) return previous
  if (!shouldAcceptGamificationSummary(previous, next)) {
    logger.warn('Rejected gamification summary that would regress XP', {
      previousXp: previous?.xp_total,
      nextXp: next.xp_total,
    })
    return {
      ...previous!,
      streak_current: Math.max(previous?.streak_current ?? 0, next.streak_current ?? 0),
      streak_ends_at: next.streak_ends_at ?? previous?.streak_ends_at ?? null,
      streak_week_days: next.streak_week_days ?? previous?.streak_week_days,
    }
  }
  return next
}

export const useGamificationStore = create<GamificationState>((set, get) => ({
  summary: null,
  previousSummary: null,
  xpSeries: [],
  achievements: [],
  leaderboard: [],
  loading: false,
  initialized: false,
  error: null,
  xpNotifications: [],
  streakAnimation: null,

  addXPNotification: (xp: number, reason?: string) => {
    const id = `xp-${Date.now()}-${Math.random()}`
    set((state) => ({
      xpNotifications: [...state.xpNotifications, { id, xp, reason }],
    }))
  },

  removeXPNotification: (id: string) => {
    set((state) => ({
      xpNotifications: state.xpNotifications.filter((n) => n.id !== id),
    }))
  },

  showStreakAnimation: (days: number, previousDays: number) => {
    set({ streakAnimation: { days, previousDays } })
  },

  clearStreakAnimation: () => {
    set({ streakAnimation: null })
  },

  initialize: async () => {
    const { user, session, initialized } = useAuthStore.getState()
    if (!initialized || !user || !session) {
      logger.warn('Cannot initialize gamification: auth not ready', { initialized, hasUser: !!user, hasSession: !!session })
      return
    }
    if (get().initialized) {
      logger.info('Gamification already initialized, skipping')
      return
    }
    if (get().loading) {
      logger.info('Gamification initialization already in progress, skipping')
      return
    }

    set({ loading: true, error: null })
    try {
      const loginRes = await gamificationApi.login().catch((err) => {
        logger.warn('Login endpoint failed:', err)
        return null
      })

      let summary: GamificationSummary | null = loginRes
      if (!summary) {
        try {
          summary = await gamificationApi.me()
        } catch (meErr: any) {
          if (meErr.status !== 404 && meErr.status !== 500) {
            throw meErr
          }
          logger.warn('Gamification not initialized, user may be new')
        }
      }

      const previousSummary = get().summary
      const accepted = applySummary(previousSummary, summary)
      const previousStreak = previousSummary?.streak_current ?? 0
      const currentStreak = accepted?.streak_current ?? 0
      const xpAwarded = summary?.xp_awarded ?? 0

      set({
        previousSummary,
        summary: accepted,
        initialized: true,
        loading: false,
        error: null,
      })

      // Drop any dashboard cache that may have stored a failed/zero payload.
      void invalidateTrainingDashboard()

      if (xpAwarded > 0) {
        setTimeout(() => {
          get().addXPNotification(xpAwarded, 'Daily login bonus')
        }, 800)
      }

      if (currentStreak > previousStreak && previousStreak > 0) {
        setTimeout(() => {
          get().showStreakAnimation(currentStreak, previousStreak)
        }, 1200)
      }

      // Enrich sidebar stats in the background , never block shell render on these.
      void Promise.allSettled([
        gamificationApi.xpTimeseries(30),
        gamificationApi.achievements(),
        gamificationApi.leaderboard(10),
      ]).then(([xpRes, achRes, lbRes]) => {
        set({
          xpSeries: xpRes.status === 'fulfilled' ? xpRes.value : [],
          achievements: achRes.status === 'fulfilled' ? achRes.value : [],
          leaderboard: lbRes.status === 'fulfilled' ? lbRes.value : [],
        })
      })
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : "Failed to load gamification"
      logger.error('Gamification initialization failed:', errorMessage)
      // Keep any previous summary; mark initialized to avoid retry loops.
      set({ 
        loading: false, 
        error: errorMessage,
        initialized: true,
      })
    }
  },

  refresh: async () => {
    set({ loading: true, error: null })
    try {
      const previousXP = get().summary?.xp_total || 0
      const previous = get().summary
      const [meRes, xpRes] = await Promise.all([gamificationApi.me(), gamificationApi.xpTimeseries(30)])
      const accepted = applySummary(previous, meRes)
      
      const newXP = accepted?.xp_total || 0
      const xpGained = newXP - previousXP
      
      if (xpGained > 0 && previousXP > 0) {
        get().addXPNotification(xpGained, 'XP earned')
      }
      
      set({
        summary: accepted,
        xpSeries: xpRes || [],
        loading: false,
      })
      void invalidateTrainingDashboard()
    } catch (e) {
      // Do not clear summary on refresh failure.
      set({ loading: false, error: e instanceof Error ? e.message : "Failed to refresh gamification" })
    }
  },

  refreshLeaderboard: async () => {
    try {
      const res = await gamificationApi.leaderboard(200)
      set({ leaderboard: res || [] })
    } catch {
      // non-fatal
    }
  },

  refreshAchievements: async () => {
    try {
      const res = await gamificationApi.achievements()
      set({ achievements: res || [] })
    } catch {
      // non-fatal
    }
  },

  reset: () => {
    set({
      summary: null,
      previousSummary: null,
      xpSeries: [],
      achievements: [],
      leaderboard: [],
      loading: false,
      initialized: false,
      error: null,
      xpNotifications: [],
      streakAnimation: null,
    })
  },
}))
