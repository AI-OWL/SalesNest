'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { useAuthStore } from '@/store/authStore'
import { useGamificationStore } from '@/store/gamificationStore'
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

  return (
    <ProtectedRoute>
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
