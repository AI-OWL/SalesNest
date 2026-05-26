'use client'

import { HeroSection } from '@/components/ui/hero-4'
import { StatsTicker } from '@/components/sections/StatsTicker'

export function HeroSection3D() {
  return (
    <div className="bg-[color:var(--cosmos-base)]">
      <div
        className="cosmos-landing-snap-section sn-cosmos-hero-inner relative flex min-h-dvh flex-col snap-start overflow-hidden"
        data-landing-snap
      >
        <HeroSection
          className="relative flex-1 min-h-0 pt-16 pb-8 md:pt-20 md:pb-10 lg:pt-24 lg:pb-12"
          title={
            <>
              Train reps before they touch real leads.
            </>
          }
          subtitle="SalesNest turns your company knowledge into Hatch practice modules, voice role-plays, and manager-ready proof so every new hire can rehearse before real pipeline is on the line."
          infoBadgeText={null}
          ctaButtonText="Book a demo"
          proofPoints={['Reps practice first', 'Managers coach what matters', 'Leaders see readiness']}
        />

        <div className="w-full border-t border-[color:var(--border)] bg-[color:var(--bg2)]">
          <StatsTicker />
        </div>
      </div>
    </div>
  )
}
