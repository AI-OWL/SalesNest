'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { LandingNav } from './components/LandingNav';
import { LandingHero } from './components/LandingHero';
import { LandingFeatures } from './components/LandingFeatures';
import { LandingCTA } from './components/LandingCTA';
import { LandingFooter } from './components/LandingFooter';
import { LandingPricingSection } from './components/LandingPricingSection';
import { LandingResourcesSection } from './components/LandingResourcesSection';
import { LandingDemoSection } from './components/LandingDemoSection';
import { LandingTeamsSection } from './components/LandingTeamsSection';

export default function LandingPage() {
  const router = useRouter();
  const { user, profile, initialized, initialize, role } = useAuthStore();

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  // Authenticated user with completed onboarding → redirect to dashboard
  useEffect(() => {
    if (!initialized) return;
    if (user && !user.is_anonymous && profile?.onboarding_completed) {
      router.replace(defaultAppHomeForRole(role));
    }
  }, [initialized, user, profile, router, role]);

  return (
    <div className="min-h-screen bg-background flex flex-col scroll-smooth">
      <LandingNav />
      <main className="flex-1">
        <LandingHero />
        <LandingFeatures />
        <LandingTeamsSection />
        <LandingPricingSection />
        <LandingResourcesSection />
        <LandingDemoSection />
        <LandingCTA />
      </main>
      <LandingFooter />
    </div>
  );
}
