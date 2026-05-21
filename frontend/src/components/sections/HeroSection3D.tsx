'use client'

import { HeroSection } from '@/components/ui/hero-4'
import { StatsTicker } from '@/components/sections/StatsTicker'

export function HeroSection3D() {
  return (
    <div className="bg-[#141416]">
      <div
        className="cosmos-landing-snap-section relative flex min-h-dvh flex-col snap-start overflow-hidden bg-[radial-gradient(950px_420px_at_50%_68%,rgba(79,142,247,0.22),transparent_68%),radial-gradient(1200px_520px_at_50%_100%,rgba(36,57,103,0.34),transparent_70%),linear-gradient(180deg,#101012_0%,#141416_52%,#1C1C1F_100%)]"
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

        <div className="w-full border-t border-white/[0.07] bg-[#1C1C1F]">
          <StatsTicker />
        </div>
      </div>
    </div>
  )
}
