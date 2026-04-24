'use client'

import { useRef } from 'react'
import { Nav } from '@/components/nav/Nav'
import { Hero } from '@/components/sections/Hero'
import { StatsTicker } from '@/components/sections/StatsTicker'
import { Features } from '@/components/sections/Features'
import { Journey } from '@/components/sections/Journey'
import { VoiceShowcase } from '@/components/sections/VoiceShowcase'
import { ForTeams } from '@/components/sections/ForTeams'
import { CtaBlock } from '@/components/sections/CtaBlock'
import { Footer } from '@/components/Footer'
import { ScrollProgress } from '@/components/ui/ScrollProgress'
import { Cursor } from '@/components/ui/Cursor'
import { useReveal } from '@/hooks/useReveal'
import { CosmosFlowBoundary } from '@/components/cosmos/CosmosFlowBoundary'

const FLOW_TOTAL = 6

export function CosmosLandingPage() {
  const scrollerRef = useRef<HTMLDivElement>(null)
  useReveal('.obsidian-cosmos .reveal', scrollerRef)

  return (
    <div className="obsidian-cosmos cosmos-landing-root">
      <Cursor />
      <ScrollProgress scrollRootRef={scrollerRef} />
      <Nav />
      <div ref={scrollerRef} className="cosmos-viewport-scroller" id="cosmos-viewport-scroller">
        <main className="cosmos-main">
          <CosmosFlowBoundary index={1} total={FLOW_TOTAL} label="Launch" gridAccent chromeWeight="full">
            <div className="cosmos-launch-stack">
              <div className="cosmos-launch-main">
                <Hero />
              </div>
              <div className="cosmos-ticker-band">
                <StatsTicker />
              </div>
            </div>
          </CosmosFlowBoundary>

          <CosmosFlowBoundary index={2} total={FLOW_TOTAL} label="Capabilities" chromeWeight="soft">
            <Features />
          </CosmosFlowBoundary>

          <CosmosFlowBoundary index={3} total={FLOW_TOTAL} label="Pipeline" gridAccent chromeWeight="soft">
            <Journey />
          </CosmosFlowBoundary>

          <CosmosFlowBoundary index={4} total={FLOW_TOTAL} label="Voice" chromeWeight="soft">
            <VoiceShowcase />
          </CosmosFlowBoundary>

          <CosmosFlowBoundary index={5} total={FLOW_TOTAL} label="Teams" chromeWeight="soft">
            <ForTeams />
          </CosmosFlowBoundary>

          <CosmosFlowBoundary index={6} total={FLOW_TOTAL} label="Ship" chromeWeight="full">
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
