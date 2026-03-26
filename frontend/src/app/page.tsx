'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/authStore';
import { LandingNav } from './components/LandingNav';
import { LandingHero } from './components/LandingHero';
import { LandingFeatures } from './components/LandingFeatures';
import { LandingCTA } from './components/LandingCTA';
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
    <div className="min-h-screen bg-background flex flex-col scroll-smooth">
      <LandingNav />
      <main className="flex-1 not-italic">
        <LandingHero />
        <LandingFeatures />
        <section id="teams" className="py-20 px-6 border-t border-border/60">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
              For revenue teams
            </h2>
            <p className="text-muted-foreground mt-3 text-base sm:text-lg">
              Rollout playbooks, admin reporting, and security for B2B orgs — without slowing reps down.
            </p>
          </div>
        </section>
        <LandingCTA />
      </main>
      <LandingFooter />
    </div>
  );
}
