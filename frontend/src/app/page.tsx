'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { CosmosLandingPage } from '@/components/cosmos/CosmosLandingPage'

export default function LandingPage() {
  const router = useRouter()
  const { user, profile, initialized, initialize, role } = useAuthStore()

  useEffect(() => {
    if (!initialized) {
      initialize()
    }
  }, [initialized, initialize])

  useEffect(() => {
    if (!initialized) return
    if (user && !user.is_anonymous && profile?.onboarding_completed) {
      router.replace(defaultAppHomeForRole(role))
    }
  }, [initialized, user, profile, router, role])

  return <CosmosLandingPage />
}
