'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthRole } from '@/lib/auth/useAuthRole'
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard'
import { ManagerHomeContent } from '@/features/home/ManagerHomeContent'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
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
      <RouteMorphLoading
        label={role === 'admin' ? 'Loading command center' : 'Loading your workspace'}
        variant="embedded"
      />
    )
  }

  if (role === 'salesrep') {
    return <SalesRepHomeDashboard layout="home" />
  }

  return <ManagerHomeContent />
}
