'use client'

import { HeroSection } from '@/components/ui/hero-4'
import { StatsTicker } from '@/components/sections/StatsTicker'
import CometHero from '@/components/ui/comet-hero'

const HERO_AVATARS = [
  { src: 'https://i.pravatar.cc/150?img=11', alt: 'Program manager', fallback: 'PM' },
  { src: 'https://i.pravatar.cc/150?img=32', alt: 'Enablement lead', fallback: 'EL' },
  { src: 'https://i.pravatar.cc/150?img=50', alt: 'Operations lead', fallback: 'OL' },
]

export function HeroSection3D() {
  return (
    <div className="bg-[#141416]">
      <div
        className="cosmos-landing-snap-section flex min-h-dvh flex-col snap-start"
        data-landing-snap
      >
        <div className="pointer-events-none absolute inset-x-0 top-16 z-0 mx-auto w-full max-w-[980px] opacity-35 blur-[0.3px]">
          <CometHero />
        </div>

        <HeroSection
          className="relative z-10 flex-1 min-h-0 pt-16 pb-8 md:pt-20 md:pb-10 lg:pt-24 lg:pb-12"
          title={
            <>
              Launch onboarding programs
              <br />
            </>
          }
          animatedTexts={['with calm operations', 'with executive visibility', 'with less manual follow-up']}
          subtitle="SalesNest gives your team one clear operating view for pre-training, go-live, and post-training so every cohort starts strong."
          infoBadgeText="Teams cut launch coordination time by 48% on average"
          ctaButtonText="Get started today"
          socialProofText="Trusted by 500+ enablement teams"
          avatars={HERO_AVATARS}
        />

        <div className="w-full border-t border-white/[0.07] bg-[#1C1C1F]">
          <StatsTicker />
        </div>
      </div>
    </div>
  )
}
