'use client'

import { useEffect } from 'react'
import { DemoBookingProvider } from '@/components/landing/DemoBookingProvider'
import { LandingNav } from '@/components/nav/LandingNav'
import { HeroSection3D } from '@/components/sections/HeroSection3D'
import { PainPoints } from '@/components/sections/PainPoints'
import { Journey } from '@/components/sections/Journey'
import { VoiceShowcase } from '@/components/sections/VoiceShowcase'
import { TestimonialsSection } from '@/components/sections/TestimonialsSection'
import { PricingSection } from '@/components/sections/PricingSection'
import { PricingClose } from '@/components/sections/PricingClose'
import { ScrollProgress } from '@/components/ui/ScrollProgress'
import { useReveal } from '@/hooks/useReveal'
import { CosmosFlowBoundary } from '@/components/cosmos/CosmosFlowBoundary'

const FLOW_TOTAL = 7

type CosmosLandingPageProps = {
  heroSubtitle: string
}

export function CosmosLandingPage({ heroSubtitle }: CosmosLandingPageProps) {
  useReveal('.obsidian-cosmos .reveal')

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('cosmos-landing-snap')
    return () => root.classList.remove('cosmos-landing-snap')
  }, [])

  return (
    <DemoBookingProvider>
      <div className="obsidian-cosmos cosmos-landing-root">
      {/* Thin teal progress bar — top of viewport, replaces floating dot */}
      <ScrollProgress />

      <LandingNav />

      <div className="cosmos-viewport-scroller">
        <main className="cosmos-main">
          {/* ── SECTION 1: Hero + product preview ── */}
          {/* No CosmosFlowBoundary here — hero owns its full viewport */}
          <HeroSection3D subtitle={heroSubtitle} />

          <hr className="section-divider" />

          <CosmosFlowBoundary index={2} total={FLOW_TOTAL} label="Reality" gridAccent chromeWeight="soft" snap={false}>
            <PainPoints />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={3} total={FLOW_TOTAL} label="System" gridAccent chromeWeight="soft" snap={false}>
            <Journey />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={4} total={FLOW_TOTAL} label="Voice" gridAccent chromeWeight="soft" snap={false}>
            <VoiceShowcase />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={5} total={FLOW_TOTAL} label="Proof" gridAccent chromeWeight="soft" snap={false}>
            <TestimonialsSection />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={6} total={FLOW_TOTAL} label="Pricing" gridAccent chromeWeight="soft" snap={false}>
            <PricingSection />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={7} total={FLOW_TOTAL} label="Included" gridAccent chromeWeight="soft" snap={false}>
            <PricingClose />
          </CosmosFlowBoundary>
        </main>
      </div>
      </div>
    </DemoBookingProvider>
  )
}
