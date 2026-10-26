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
import { ImpactStatsSection } from '@/components/sections/ImpactStatsSection'
import { TestimonialsSection } from '@/components/sections/TestimonialsSection'
import { PlatformFeatures } from '@/components/sections/PlatformFeatures'
import { PlatformImpactBand } from '@/components/sections/PlatformImpactBand'
import { LandingFaq } from '@/components/sections/LandingFaq'
import { PricingClose } from '@/components/sections/PricingClose'
import { ScrollProgress } from '@/components/ui/ScrollProgress'
import { useReveal } from '@/hooks/useReveal'
import { useLandingSectionSnap } from '@/hooks/useLandingSectionSnap'
import { CosmosFlowBoundary } from '@/components/cosmos/CosmosFlowBoundary'
import { MarketingThemeScope } from '@/components/theme/MarketingThemeScope'

type CosmosLandingPageProps = {
  heroSubtitle: string
}

export function CosmosLandingPage({ heroSubtitle }: CosmosLandingPageProps) {
  const landingScrollRef = useRef<HTMLDivElement>(null)
  useReveal('.obsidian-cosmos .reveal', landingScrollRef)
  useLandingSectionSnap(true)

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('cosmos-landing-snap')
    // Always land on the hero — hash links and focus() elsewhere must not steal first paint.
    if (!window.location.hash) {
      const scroller = document.querySelector<HTMLElement>('.cosmos-landing-root')
      if (scroller) scroller.scrollTop = 0
      window.scrollTo(0, 0)
    }
    return () => root.classList.remove('cosmos-landing-snap')
  }, [])

  return (
    <MarketingThemeScope>
    <DemoBookingProvider>
      <div ref={landingScrollRef} className="obsidian-cosmos cosmos-landing-root">
      <ScrollProgress />

      <LandingNav />

      <div className="cosmos-viewport-scroller">
        <main className="cosmos-main">
          <div className="cosmos-landing-screen" data-landing-snap>
            <HeroSection3D subtitle={heroSubtitle} />
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <ProblemEvidence />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <Journey />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <BeliefQuote />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <ImpactStatsSection />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <McpIntegrationsSection />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <FlockPracticeSection />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <PlatformFeatures />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <VoiceShowcase />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <PlatformImpactBand />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <LandingFaq />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <TestimonialsSection />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <PricingClose />
            </CosmosFlowBoundary>
          </div>
        </main>
      </div>
      </div>
    </DemoBookingProvider>
    </MarketingThemeScope>
  )
}
