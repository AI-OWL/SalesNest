'use client'

import { useEffect, useRef } from 'react'
import { DemoBookingProvider } from '@/components/landing/DemoBookingProvider'
import { LandingNav } from '@/components/nav/LandingNav'
import { HeroSection3D } from '@/components/sections/HeroSection3D'
import { ProblemEvidence } from '@/components/sections/ProblemEvidence'
import { Journey } from '@/components/sections/Journey'
import { VoiceShowcase } from '@/components/sections/VoiceShowcase'
import { BeliefQuote } from '@/components/sections/BeliefQuote'
import { McpIntegrationsSection } from '@/components/sections/McpIntegrationsSection'
import { FlockPracticeSection } from '@/components/sections/FlockPracticeSection'
import { TestimonialsSection } from '@/components/sections/TestimonialsSection'
import { PlatformImpactBand } from '@/components/sections/PlatformImpactBand'
import { LandingFaq } from '@/components/sections/LandingFaq'
import { PricingClose } from '@/components/sections/PricingClose'
import { ScrollProgress } from '@/components/ui/ScrollProgress'
import { useReveal } from '@/hooks/useReveal'
import { MarketingThemeScope } from '@/components/theme/MarketingThemeScope'
import { PublicLegalFooter } from '@/components/legal/PublicLegalFooter'

type CosmosLandingPageProps = {
  heroSubtitle: string
}

export function CosmosLandingPage({ heroSubtitle }: CosmosLandingPageProps) {
  const landingScrollRef = useRef<HTMLDivElement>(null)
  useReveal('.sn-atlassian-landing .reveal', landingScrollRef)

  useEffect(() => {
    // Always start at the hero; the landing root (not window) is the scroll container.
    if (!window.location.hash && landingScrollRef.current) {
      landingScrollRef.current.scrollTop = 0
    }
  }, [])

  return (
    <MarketingThemeScope>
      <DemoBookingProvider>
        <div
          ref={landingScrollRef}
          className="obsidian-cosmos cosmos-landing-root sn-atlassian-landing w-full bg-[#F6F7FA] text-[#020202]"
          style={
            {
              // The app shell is a 100dvh overflow-hidden box, so the landing root must be the scroller.
              height: '100dvh',
              maxHeight: '100dvh',
              overflowY: 'auto',
              overflowX: 'clip',
              scrollSnapType: 'none',
              overscrollBehaviorY: 'contain',
              '--font-display': 'var(--font-sans)',
              '--font-body': 'var(--font-sans)',
              '--font-mono': 'var(--font-cosmos-mono, ui-monospace, "SF Mono", Menlo, monospace)',
              '--cosmos-base': '#F6F7FA',
              '--bg': '#F6F7FA',
              '--bg2': '#FFFFFF',
              '--bg3': '#F1F3F8',
              '--bg4': '#E6E4EE',
              '--s1': '#FFFFFF',
              '--s2': '#F6F7FA',
              '--s3': '#EEF0F6',
              '--t1': '#020202',
              '--t2': '#5F6063',
              '--t3': '#A2A2A8',
              '--text': '#020202',
              '--text-subhead': '#5F6063',
              '--text-60': '#5F6063',
              '--text-40': '#7E8087',
              '--border': 'rgba(2, 2, 2, 0.07)',
              '--border-hover': 'rgba(79, 158, 228, 0.35)',
              '--line2': 'rgba(2, 2, 2, 0.08)',
              '--blue': '#4F9EE4',
              '--blue-h': '#2246D4',
              '--teal': '#4F9EE4',
              '--brand': '#4F9EE4',
              '--brand-hover': '#2246D4',
              '--sn-partner-edge': '#F6F7FA',
              '--sn-partner-caption': '#A2A2A8',
              '--sn-partner-logo': '#5F6063',
            } as React.CSSProperties
          }
        >
          <ScrollProgress scrollRootRef={landingScrollRef} />
          <LandingNav />

          <main className="relative w-full">
            <HeroSection3D subtitle={heroSubtitle} />
            <BeliefQuote scrollRootRef={landingScrollRef} />
            <ProblemEvidence scrollRootRef={landingScrollRef} />
            <Journey scrollRootRef={landingScrollRef} />
            <McpIntegrationsSection />
            <FlockPracticeSection scrollRootRef={landingScrollRef} />
            <VoiceShowcase />
            <PlatformImpactBand />
            <LandingFaq />
            <TestimonialsSection />
            <PricingClose scrollRootRef={landingScrollRef} />
          </main>

          <div className="px-4 pb-8 pt-2 sm:px-6 lg:px-8">
            <PublicLegalFooter
              variant="marketing"
              className="mx-auto max-w-6xl rounded-[24px] border border-black/[0.055] bg-white shadow-[0_14px_40px_-20px_rgba(34,70,212,0.08)]"
            />
          </div>
        </div>
      </DemoBookingProvider>
    </MarketingThemeScope>
  )
}
