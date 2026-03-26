import { create } from "zustand"
import {
  gamificationApi,
  type AchievementItem,
  type GamificationSummary,
  type LeaderboardEntry,
  type XpTimeseriesPoint,
} from "@/features/gamification/api"
import { invalidateTrainingDashboard } from "@/features/training/dashboardQuery"
import { useAuthStore } from "@/store/authStore"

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
  /** Merge dashboard snapshot into store (first paint + after dashboard refetch). */
  mergeSummaryFromDashboard: (summary: GamificationSummary) => void
  reset: () => void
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
      // Fast path: summary first so the dashboard can render real level/XP immediately.
      // Heavy endpoints (achievements, full leaderboard, XP series) hydrate in the background.
      let summary: GamificationSummary | null = null
      try {
        summary = await gamificationApi.login()
        logger.info(`Login registered, XP awarded: ${summary?.xp_awarded ?? 0}`)
      } catch (loginErr) {
        logger.warn('Login endpoint failed, trying to get current state:', loginErr)
        try {
          summary = await gamificationApi.me()
        } catch (meErr: unknown) {
          const status = (meErr as { status?: number })?.status
          if (status === 404 || status === 500) {
            logger.warn('Gamification not initialized, user may be new')
          } else {
            throw meErr
          }
        }
      }

      const previousSummary = get().summary
      const previousStreak = previousSummary?.streak_current ?? 0
      const currentStreak = summary?.streak_current ?? 0

      const xpAwarded = summary?.xp_awarded ?? 0
      if (xpAwarded > 0) {
        setTimeout(() => {
          get().addXPNotification(xpAwarded, 'Daily login bonus')
        }, 400)
      }

      if (currentStreak > previousStreak && previousStreak > 0) {
        setTimeout(() => {
          get().showStreakAnimation(currentStreak, previousStreak)
        }, 800)
      }

      set({
        previousSummary,
        summary: summary || null,
        initialized: true,
        loading: false,
        error: null,
      })

      // Hydrate achievements, leaderboard slice, and XP series in parallel (faster full store; server handles concurrency).
      void (async () => {
        const [achData, lbData, xpData] = await Promise.all([
          gamificationApi.achievements().catch(() => []),
          gamificationApi.leaderboard(20).catch(() => []),
          gamificationApi.xpTimeseries(30).catch(() => []),
        ])
        set({ achievements: achData, leaderboard: lbData, xpSeries: xpData })
      })()
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : "Failed to load gamification"
      logger.error('Gamification initialization failed:', errorMessage)
      // Set initialized to true even on error to prevent infinite retry loops
      set({ 
        loading: false, 
        error: errorMessage,
        initialized: true, // Mark as initialized to prevent retry loops
      })
    }
  },

  refresh: async () => {
    set({ loading: true, error: null })
    try {
      const previousXP = get().summary?.xp_total || 0
      const [meRes, xpRes] = await Promise.all([gamificationApi.me(), gamificationApi.xpTimeseries(30)])
      
      const newXP = meRes?.xp_total || 0
      const xpGained = newXP - previousXP
      
      // Show XP notification if XP was gained (but not on initial load)
      if (xpGained > 0 && previousXP > 0) {
        get().addXPNotification(xpGained, 'XP earned')
      }
      
      set({
        summary: meRes,
        xpSeries: xpRes || [],
        loading: false,
      })
      void invalidateTrainingDashboard()
    } catch (e) {
      set({ loading: false, error: e instanceof Error ? e.message : "Failed to refresh gamification" })
    }
  },

  refreshLeaderboard: async () => {
    try {
      const res = await gamificationApi.leaderboard(100)
      set({ leaderboard: res || [] })
      void invalidateTrainingDashboard()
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

  mergeSummaryFromDashboard: (incoming) => {
    set((state) => {
      if (!state.summary) return { summary: incoming }
      return { summary: { ...state.summary, ...incoming } }
    })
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


