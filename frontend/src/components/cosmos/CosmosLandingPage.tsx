'use client'

import { useEffect } from 'react'
import { DemoBookingProvider } from '@/components/landing/DemoBookingProvider'
import { LandingNav } from '@/components/nav/LandingNav'
import { HeroSection3D } from '@/components/sections/HeroSection3D'
import { PainPoints } from '@/components/sections/PainPoints'
import { Journey } from '@/components/sections/Journey'
import { VoiceShowcase } from '@/components/sections/VoiceShowcase'
import { ImpactStatsSection } from '@/components/sections/ImpactStatsSection'
import { TestimonialsSection } from '@/components/sections/TestimonialsSection'
import { ConnectSystemsSection } from '@/components/sections/ConnectSystemsSection'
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
  useReveal('.obsidian-cosmos .reveal')
  useLandingSectionSnap(true)

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('cosmos-landing-snap')
    return () => root.classList.remove('cosmos-landing-snap')
  }, [])

  return (
    <MarketingThemeScope>
    <DemoBookingProvider>
      <div className="obsidian-cosmos cosmos-landing-root">
      {/* Thin teal progress bar — top of viewport, replaces floating dot */}
      <ScrollProgress />

      <LandingNav />

      <div className="cosmos-viewport-scroller">
        <main className="cosmos-main">
          <div className="cosmos-landing-screen" data-landing-snap>
            <HeroSection3D subtitle={heroSubtitle} />
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <PainPoints />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <Journey />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <VoiceShowcase />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <ImpactStatsSection />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <TestimonialsSection />
            </CosmosFlowBoundary>
          </div>
          <div className="cosmos-landing-screen" data-landing-snap>
            <CosmosFlowBoundary gridAccent chromeWeight="soft" className="h-full min-h-0">
              <ConnectSystemsSection />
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
