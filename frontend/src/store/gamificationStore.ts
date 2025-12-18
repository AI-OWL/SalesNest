import { create } from "zustand"
import { gamificationApi, type GamificationSummary, type AchievementItem, type LeaderboardEntry, type XpTimeseriesPoint } from "@/features/gamification/api"
import { useAuthStore } from "@/store/authStore"

// Simple logger for development
const logger = {
  warn: (msg: string, ...args: any[]) => console.warn(`[GamificationStore] ${msg}`, ...args),
  error: (msg: string, ...args: any[]) => console.error(`[GamificationStore] ${msg}`, ...args),
  info: (msg: string, ...args: any[]) => console.log(`[GamificationStore] ${msg}`, ...args),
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
      // Gamification is now automatically initialized on auth login
      // Just fetch the current state (no need to call /login endpoint)
      // The /login endpoint is optional and only needed for manual refresh
      
      // Always call login endpoint first to register login and get XP/streak updates
      // This is idempotent (only awards XP once per day)
      let summary: GamificationSummary | null = null
      try {
        // Call login endpoint to register login (awards XP and updates streak)
        summary = await gamificationApi.login()
        logger.info(`Login registered, XP awarded: ${summary?.xp_awarded ?? 0}`)
      } catch (e: any) {
        // If login endpoint fails, try to get current state
        logger.warn('Login endpoint failed, trying to get current state:', e)
        try {
          summary = await gamificationApi.me()
        } catch (meErr: any) {
          // If user doesn't have gamification record yet, this is a new user
          if (meErr.status === 404 || meErr.status === 500) {
            logger.warn('Gamification not initialized, user may be new')
            // Continue with null summary - will show default values
          } else {
            throw meErr
          }
        }
      }

      // Fetch data in parallel, but handle errors gracefully
      const [xpRes, achRes, lbRes] = await Promise.allSettled([
        gamificationApi.xpTimeseries(30).catch(err => {
          logger.warn('Failed to fetch XP timeseries:', err);
          return [];
        }),
        gamificationApi.achievements().catch(err => {
          logger.warn('Failed to fetch achievements:', err);
          return [];
        }),
        gamificationApi.leaderboard(200).catch(err => {
          logger.warn('Failed to fetch leaderboard:', err);
          return [];
        }),
      ])

      // Extract results from Promise.allSettled
      const xpData = xpRes.status === 'fulfilled' ? xpRes.value : []
      const achData = achRes.status === 'fulfilled' ? achRes.value : []
      const lbData = lbRes.status === 'fulfilled' ? lbRes.value : []

      // Check for changes to trigger animations
      const previousSummary = get().summary
      const previousStreak = previousSummary?.streak_current ?? 0
      const currentStreak = summary?.streak_current ?? 0

      // Show XP notification if XP was awarded (from login or summary)
      const xpAwarded = summary?.xp_awarded ?? 0
      if (xpAwarded > 0) {
        // Add a small delay to ensure the notification appears after page load
        setTimeout(() => {
          get().addXPNotification(xpAwarded, 'Daily login bonus')
        }, 800)
      }

      // Show streak animation if streak increased
      if (currentStreak > previousStreak && previousStreak > 0) {
        setTimeout(() => {
          get().showStreakAnimation(currentStreak, previousStreak)
        }, 1200) // Show after XP notification
      }

      set({
        previousSummary: previousSummary,
        summary: summary || null,
        xpSeries: xpData,
        achievements: achData,
        leaderboard: lbData,
        initialized: true,
        loading: false,
        error: null, // Clear any previous errors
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
}))


