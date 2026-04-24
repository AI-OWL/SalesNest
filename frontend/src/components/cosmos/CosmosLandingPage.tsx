'use client'

import { Nav } from '@/components/nav/Nav'
import { HeroSection3D } from '@/components/sections/HeroSection3D'
import { StatsTicker } from '@/components/sections/StatsTicker'
import { Features } from '@/components/sections/Features'
import { Journey } from '@/components/sections/Journey'
import { VoiceShowcase } from '@/components/sections/VoiceShowcase'
import { ForTeams } from '@/components/sections/ForTeams'
import { TestimonialsSection } from '@/components/sections/TestimonialsSection'
import { PricingSection } from '@/components/sections/PricingSection'
import { CtaBlock } from '@/components/sections/CtaBlock'
import { Footer } from '@/components/Footer'
import { ScrollProgress } from '@/components/ui/ScrollProgress'
import { useReveal } from '@/hooks/useReveal'
import { CosmosFlowBoundary } from '@/components/cosmos/CosmosFlowBoundary'

const FLOW_TOTAL = 7

export function CosmosLandingPage() {
  useReveal('.obsidian-cosmos .reveal')

  return (
    <div className="obsidian-cosmos cosmos-landing-root">
      {/* Thin teal progress bar — top of viewport, replaces floating dot */}
      <ScrollProgress />

      {/* Fixed nav — sits above Spline z-index via z-[100] in CSS */}
      <Nav />

      <div className="cosmos-viewport-scroller">
        <main className="cosmos-main">
          {/* ── SECTION 1: 3D Spline hero + dashboard preview ── */}
          {/* No CosmosFlowBoundary here — hero owns its full viewport */}
          <HeroSection3D />

          {/* Stats ticker — appears right below the dashboard preview */}
          <div style={{ background: '#0D1117', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <StatsTicker />
          </div>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={2} total={FLOW_TOTAL} label="Capabilities" chromeWeight="soft" snap={false}>
            <Features />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={3} total={FLOW_TOTAL} label="Pipeline" gridAccent chromeWeight="soft" snap={false}>
            <Journey />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={4} total={FLOW_TOTAL} label="Voice" chromeWeight="soft" snap={false}>
            <VoiceShowcase />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <CosmosFlowBoundary index={5} total={FLOW_TOTAL} label="Teams" chromeWeight="soft" snap={false}>
            <ForTeams />
          </CosmosFlowBoundary>

          <hr className="section-divider" />

          <TestimonialsSection />

          <hr className="section-divider" />

          <PricingSection />

          <hr className="section-divider" />

          <CosmosFlowBoundary index={7} total={FLOW_TOTAL} label="Ship" chromeWeight="full" snap={false}>
            <CtaBlock />
          </CosmosFlowBoundary>
        </main>

        <div className="cosmos-after-snap">
          <Footer />
        </div>
      </div>
    </div>
  )
}
