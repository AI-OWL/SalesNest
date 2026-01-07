"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Navbar } from "./Navbar"
import { useGamificationStore } from "@/store/gamificationStore"
import { useAuthStore } from "@/store/authStore"
import { XPNotificationManager } from "@/components/gamification/XPNotification"
import { StreakAnimation } from "@/components/gamification/StreakAnimation"
import { LoadingAnimation } from "@/components/gamification/LoadingAnimation"

interface AppShellProps {
  children: React.ReactNode
  showNavbar?: boolean
  className?: string
}

export function AppShell({
  children,
  showNavbar = true,
  className,
}: AppShellProps) {
  const { initialized: authInitialized, loading: authLoading, user, session } = useAuthStore()
  const { 
    initialize: initGamification, 
    xpNotifications, 
    removeXPNotification,
    streakAnimation,
    clearStreakAnimation,
    initialized: gamificationInitialized,
    loading: gamificationLoading
  } = useGamificationStore()

  const [showLoadingAnimation, setShowLoadingAnimation] = React.useState(true)
  const [animationComplete, setAnimationComplete] = React.useState(false)

  React.useEffect(() => {
    if (!authInitialized || authLoading) return
    if (!user || !session) return
    
    // Ensure we have a valid token before initializing gamification
    const initializeWithToken = async () => {
      try {
        const token = await useAuthStore.getState().getToken()
        if (!token) {
          console.warn('[AppShell] No token available, skipping gamification initialization')
          return
        }
        await initGamification()
      } catch (error) {
        console.error('[AppShell] Failed to initialize gamification:', error)
      }
    }
    
    initializeWithToken()
  }, [authInitialized, authLoading, user, session, initGamification])

  // Check if all data is loaded (for egg animation)
  const allDataLoaded = React.useMemo(() => {
    if (!authInitialized || authLoading) return false
    if (!user || !session) return false
    if (!gamificationInitialized || gamificationLoading) return false
    // Data is considered loaded once gamification is initialized
    return true
  }, [authInitialized, authLoading, user, session, gamificationInitialized, gamificationLoading])

  return (
    <div className="min-h-screen bg-background">
      {/* Loading Animation - Global for all pages */}
      {showLoadingAnimation && (
        <LoadingAnimation
          isLoading={!allDataLoaded}
          onComplete={() => {
            setAnimationComplete(true)
            setTimeout(() => setShowLoadingAnimation(false), 500)
          }}
        />
      )}

      {showNavbar && <Navbar />}
      <main className={cn("", className, showLoadingAnimation ? 'opacity-0' : 'opacity-100 transition-opacity duration-700')}>
        {children}
      </main>
      {/* XP Notifications */}
      {xpNotifications.length > 0 && (
        <XPNotificationManager
          notifications={xpNotifications}
          onRemove={removeXPNotification}
        />
      )}
      {/* Streak Animation */}
      {streakAnimation && (
        <StreakAnimation
          days={streakAnimation.days}
          previousDays={streakAnimation.previousDays}
          onComplete={clearStreakAnimation}
        />
      )}
    </div>
  )
}
