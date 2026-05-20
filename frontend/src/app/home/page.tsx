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
      <div className="min-h-screen bg-[color:var(--bg)]">
        <div className="border-b border-white/[0.06] px-6 py-9 sm:px-8">
          <Skeleton className="h-8 w-48 rounded-lg bg-[color:var(--s2)]" />
          <Skeleton className="mt-3 h-4 w-64 rounded bg-[color:var(--s2)]/80" />
        </div>
        <div className="mx-auto max-w-[72rem] px-6 py-6 sm:px-8">
          <Skeleton className="h-[min(280px,45vh)] w-full rounded-2xl bg-[color:var(--s2)]/90" />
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
