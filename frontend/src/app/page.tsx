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
    if (!user || user.is_anonymous) return

    // Sales reps never go through onboarding — send straight to /home
    if (role === 'salesrep') {
      router.replace('/home')
      return
    }

    // Owners and admins only redirect after completing onboarding
    if (profile?.onboarding_completed) {
      router.replace(defaultAppHomeForRole(role))
    }
  }, [initialized, user, profile, router, role])

  return <CosmosLandingPage />
}