'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthRole } from '@/lib/auth/useAuthRole'
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard'
import { ManagerHomeContent } from '@/features/home/ManagerHomeContent'
import { RepRouteSkeleton } from '@/components/layout/rep-route-skeletons'
import { RepLoadingBanner } from '@/components/layout/RepLoadingBanner'
import { useAppTopLoader } from '@/hooks/useAppTopLoader'

export default function Home() {
  const router = useRouter()
  const role = useAuthRole()

  useEffect(() => {
    if (role === 'admin') {
      router.replace('/dashboard')
    }
  }, [role, router])

  useAppTopLoader(role == null || role === 'admin')

  if (role == null || role === 'admin') {
    return (
      <div className="min-h-0 flex-1 bg-[color:var(--bg)] px-6 py-6 sm:px-10 sm:py-7" aria-busy="true" aria-label="Loading home">
        <RepLoadingBanner context="home" label="Loading your workspace" />
        <div className="mt-6">
          <RepRouteSkeleton variant="home" />
        </div>
      </div>
    )
  }

  if (role === 'salesrep') {
    return <SalesRepHomeDashboard layout="home" />
  }

  return <ManagerHomeContent />
}
