'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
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

  if (role == null) {
    return <RouteMorphLoading variant="embedded" label="Loading your workspace" />
  }

  if (role === 'admin') {
    return <RouteMorphLoading variant="embedded" label="Opening workspace" />
  }

  if (role === 'salesrep') {
    return <SalesRepHomeDashboard layout="home" />
  }

  return <ManagerHomeContent />
}
