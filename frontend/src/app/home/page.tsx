'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
import { Skeleton } from '@/components/ui/skeleton'
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard'
import { ManagerHomeContent } from '@/features/home/ManagerHomeContent'

export default function Home() {
  const router = useRouter()
  const { user, role, session, initialized: authInitialized } = useAuthStore()
  const {
    summary,
    initialize: initGamification,
    initialized: gamInitialized,
  } = useGamificationStore()

  useEffect(() => {
    if (role === 'owner') {
      router.replace('/dashboard')
    }
  }, [role, router])

  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) {
      void initGamification()
    }
  }, [authInitialized, user, session, gamInitialized, initGamification])

  const homeLoadingFallback =
    role === 'salesrep' ? (
      <div className="sn-dashboard relative min-h-screen bg-background">
        <div className="mx-auto w-full max-w-[min(100%,92rem)] px-10 pb-16 pt-7">
          <div className="space-y-8 border-b border-[color:var(--line2)] pb-7">
            <Skeleton className="h-3 w-24 rounded bg-[color:var(--s2)]" />
            <Skeleton className="h-9 w-64 max-w-full rounded-lg bg-[color:var(--s2)]" />
            <Skeleton className="h-4 w-80 max-w-full rounded bg-[color:var(--s2)]/80" />
          </div>
          <Skeleton className="mt-8 h-[min(320px,45vh)] w-full rounded-[12px] bg-[color:var(--s2)]/90" />
        </div>
      </div>
    ) : undefined

  return (
    <ProtectedRoute loadingFallback={homeLoadingFallback}>
      <AppShell>
        {role === 'salesrep' ? (
          <SalesRepHomeDashboard layout="home" />
        ) : (
          <ManagerHomeContent />
        )}
      </AppShell>
    </ProtectedRoute>
  )
}
