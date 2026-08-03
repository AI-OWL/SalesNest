'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthRole } from '@/lib/auth/useAuthRole'
import { SalesRepHomeDashboard } from '@/features/home/SalesRepHomeDashboard'
import { ManagerHomeContent } from '@/features/home/ManagerHomeContent'
import { useLoginSplashStore } from '@/store/loginSplashStore'

export default function Home() {
  const router = useRouter()
  const role = useAuthRole()
  const hideLoginSplash = useLoginSplashStore((s) => s.hide)

  useEffect(() => {
    if (role === 'admin') {
      router.replace('/dashboard')
    }
  }, [role, router])

  // Rep / manager home is ready — dismiss login splash for seamless handoff.
  // Admin keeps splash until command center paints (HatchDashboard).
  useEffect(() => {
    if (role == null || role === 'admin') return
    hideLoginSplash()
  }, [role, hideLoginSplash])

  if (role == null || role === 'admin') {
    return null
  }

  if (role === 'salesrep') {
    return <SalesRepHomeDashboard layout="home" />
  }

  return <ManagerHomeContent />
}
