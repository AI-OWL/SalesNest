'use client';

import { HeroSection } from '@/components/ui/hero-4';
import { StatsTicker } from '@/components/sections/StatsTicker';
import CometHero from '@/components/ui/comet-hero';

export function HeroSection3D() {
  return (
    <div className="bg-[#141416]">
      <div className="cosmos-landing-snap-section flex min-h-dvh flex-col snap-start" data-landing-snap>
        <div className="pointer-events-none absolute inset-x-0 top-16 z-0 mx-auto w-full max-w-[980px] opacity-35 blur-[0.3px]">
          <CometHero />
        </div>

        <HeroSection
          className="relative z-10 flex min-h-0 flex-1 pt-16 pb-8 md:pt-20 md:pb-10 lg:pt-24 lg:pb-12"
          title={<>Train reps before they touch real leads.</>}
          subtitle="SalesNest gives your team one clear operating view for pre-training, go-live, and post-training so every cohort starts strong."
          ctaButtonText="Request pricing"
          ctaHref="/lp/pricing"
          socialProofVariant="logos"
        />

        <div className="w-full border-t border-white/[0.07] bg-[#1C1C1F]">
          <StatsTicker />
        </div>
      </div>
    </div>
  );
}
