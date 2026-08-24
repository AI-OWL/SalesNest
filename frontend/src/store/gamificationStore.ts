import { create } from "zustand"
import { gamificationApi, type GamificationSummary, type AchievementItem, type LeaderboardEntry, type XpTimeseriesPoint } from "@/features/gamification/api"
import { mergeGamificationSummary } from "@/features/gamification/mergeGamificationSummary"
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
      const previousStreak = previousSummary?.streak_current ?? 0
      const merged = mergeGamificationSummary(summary, previousSummary)
      const currentStreak = merged?.streak_current ?? 0
      const xpAwarded = summary?.xp_awarded ?? 0

      set({
        previousSummary,
        summary: merged,
        initialized: true,
        loading: false,
        error: null,
      })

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

      // Enrich sidebar stats in the background — never block shell render on these.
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
      
      const merged = mergeGamificationSummary(meRes, get().summary)
      const newXP = merged?.xp_total || 0
      const xpGained = newXP - previousXP
      
      // Show XP notification if XP was gained (but not on initial load)
      if (xpGained > 0 && previousXP > 0) {
        get().addXPNotification(xpGained, 'XP earned')
      }
      
      set({
        summary: merged,
        xpSeries: xpRes || [],
        loading: false,
      })
    } catch (e) {
      set({ loading: false, error: e instanceof Error ? e.message : "Failed to refresh gamification" })
    }
  },

  refreshLeaderboard: async () => {
    try {
      // Request more users to ensure we get all users from DB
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


