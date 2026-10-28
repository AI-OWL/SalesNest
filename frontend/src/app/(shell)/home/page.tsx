'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthRole } from '@/lib/auth/useAuthRole'
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard'
import { ManagerHomeContent } from '@/features/home/ManagerHomeContent'
import { RepHomePageSkeleton } from '@/components/layout/rep-route-skeletons'
import { CommandCenterRouteSkeletonContent } from '@/components/ui/SalesNestSkeletonSections'
import { useAppTopLoader } from '@/hooks/useAppTopLoader'
import { isStaffRole, isOwnerRole, isPlatformAdminRole } from '@/lib/auth/roles'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'

export default function Home() {
  const router = useRouter()
  const role = useAuthRole()

  useEffect(() => {
    if (isPlatformAdminRole(role) || isOwnerRole(role) || isStaffRole(role)) {
      router.replace(defaultAppHomeForRole(role))
    }
  }, [role, router])

  const waiting = role == null || isStaffRole(role) || isPlatformAdminRole(role)
  useAppTopLoader(waiting)

  if (waiting) {
    const label = isStaffRole(role) ? 'Loading command center' : 'Loading your workspace'
    return (
      <div aria-busy aria-label={label}>
        {isStaffRole(role) ? <CommandCenterRouteSkeletonContent /> : <RepHomePageSkeleton />}
      </div>
    )
  }

  if (role === 'salesrep') {
    return (
      <div className="page-enter">
        <SalesRepHomeDashboard layout="home" />
      </div>
    )
  }

  return (
    <div className="page-enter">
      <ManagerHomeContent />
    </div>
  )
}
