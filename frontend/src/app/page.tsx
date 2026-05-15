'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { isFirstTimeCompanyDnaOnboardingUser } from '@/lib/firstTimeCompanyDnaOnboarding'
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
    if (profile === null) return
    if (profile.onboarding_completed) {
      router.replace(defaultAppHomeForRole(role))
      return
    }
    if (role === 'salesrep') {
      router.replace(defaultAppHomeForRole(role))
      return
    }
    if (isFirstTimeCompanyDnaOnboardingUser(profile, user)) {
      router.replace('/onboarding/company-dna')
    }
  }, [initialized, user, profile, router, role])

  return <CosmosLandingPage />
}