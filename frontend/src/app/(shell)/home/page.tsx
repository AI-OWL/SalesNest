'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { useAuthRole } from '@/lib/auth/useAuthRole'
import { useGamificationStore } from '@/store/gamificationStore'
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard'
import { ManagerHomeContent } from '@/features/home/ManagerHomeContent'
import { RepRouteSkeleton } from '@/components/layout/rep-route-skeletons'
import { useAppTopLoader } from '@/hooks/useAppTopLoader'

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

  useAppTopLoader(role == null || role === 'admin')

  if (role == null || role === 'admin') {
    return (
      <div className="min-h-0 flex-1 bg-[color:var(--bg)]" aria-busy="true" aria-label="Loading home">
        <RepRouteSkeleton variant="home" />
      </div>
    )
  }

  if (role === 'salesrep') {
    return <SalesRepHomeDashboard layout="home" />
  }

  return <ManagerHomeContent />
}
