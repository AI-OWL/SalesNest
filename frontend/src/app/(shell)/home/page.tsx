'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthRole } from '@/lib/auth/useAuthRole'
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard'
import { ManagerHomeContent } from '@/features/home/ManagerHomeContent'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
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

  useAppTopLoader(role == null || isStaffRole(role) || isPlatformAdminRole(role))

  if (role == null || isStaffRole(role) || isPlatformAdminRole(role)) {
    return (
      <RouteMorphLoading
        label={isStaffRole(role) ? 'Loading command center' : 'Loading your workspace'}
        variant="embedded"
      />
    )
  }

  if (role === 'salesrep') {
    return <SalesRepHomeDashboard layout="home" />
  }

  return <ManagerHomeContent />
}
