'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { LandingNav } from './components/LandingNav';
import { LandingHero } from './components/LandingHero';
import { LandingFeatures } from './components/LandingFeatures';
import { LandingInfoSections } from './components/LandingInfoSections';
import { LandingFooter } from './components/LandingFooter';

export default function LandingPage() {
  const router = useRouter();
  const { user, profile, initialized, initialize } = useAuthStore();

  useEffect(() => {
    if (!initialized) {
      initialize();
    }
  }, [initialized, initialize]);

  // Authenticated user with completed onboarding → redirect to dashboard
  useEffect(() => {
    if (!initialized) return;
    if (user && !user.is_anonymous && profile?.onboarding_completed) {
      router.replace('/home');
    }
  }, [initialized, user, profile, router]);

  return (
    <div className="min-h-screen bg-background flex flex-col scroll-smooth antialiased">
      <LandingNav />

      <main className="flex-1">
        {/* Hero — full-viewport entry point */}
        <LandingHero />

        {/* Subtle divider between hero and feature strip */}
        <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mx-6 sm:mx-12" />

        {/* Feature strip — concise capability overview */}
        <LandingFeatures />

        {/* Divider */}
        <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mx-6 sm:mx-12" />

        {/* Detailed info sections — about, features, teams, pricing, resources, demo */}
        <LandingInfoSections />
      </main>

      <LandingFooter />
    </div>
  );
}