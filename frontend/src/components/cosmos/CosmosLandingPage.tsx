'use client'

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
import { LenisProvider } from '@/components/providers/LenisProvider'
import { useReveal } from '@/hooks/useReveal'

export function CosmosLandingPage() {
  useReveal()

  return (
    <div className="obsidian-cosmos min-h-screen">
      <LenisProvider>
        <Cursor />
        <ScrollProgress />
        <Nav />
        <main>
          <Hero />
          <StatsTicker />
          <Features />
          <Journey />
          <VoiceShowcase />
          <ForTeams />
          <CtaBlock />
        </main>
        <Footer />
      </LenisProvider>
    </div>
  )
}
