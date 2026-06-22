'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { useAuthStore } from '@/store/authStore'
import { useAuthRole } from '@/lib/auth/useAuthRole'
import { useGamificationStore } from '@/store/gamificationStore'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard'
import { ManagerHomeContent } from '@/features/home/ManagerHomeContent'

export default function Home() {
  const router = useRouter()
  const { user, session, initialized: authInitialized } = useAuthStore()
  const role = useAuthRole()
  const {
    summary,
    initialize: initGamification,
    initialized: gamInitialized,
  } = useGamificationStore()

  useEffect(() => {
    if (role === 'admin') {
      router.replace('/dashboard')
    }
  }, [role, router])

  useEffect(() => {
    if (authInitialized && user && session && !gamInitialized) {
      void initGamification()
    }
  }, [authInitialized, user, session, gamInitialized, initGamification])

  const homeLoadingFallback = (
    <AppShell>
      <RouteMorphLoading variant="embedded" label="Loading your workspace" />
    </AppShell>
  )

  const homeBody =
    role == null ? (
      <RouteMorphLoading variant="embedded" label="Loading your workspace" />
    ) : role === 'admin' ? (
      <RouteMorphLoading variant="embedded" label="Opening workspace" />
    ) : role === 'salesrep' ? (
      <SalesRepHomeDashboard layout="home" />
    ) : (
      <ManagerHomeContent />
    )

  return (
    <ProtectedRoute loadingFallback={homeLoadingFallback}>
      <AppShell>{homeBody}</AppShell>
    </ProtectedRoute>
  )
}
