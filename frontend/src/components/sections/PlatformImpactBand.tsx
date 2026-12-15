'use client'

import StatsBand from '@/components/ui/stats-band'
import { stats as salesNestImpactStats } from '@/components/ui/stats-band-utils/stats-band-data'

/**
 * Partnership and service delivery numbers on crisp white architectural card.
 */
export function PlatformImpactBand() {
  return (
    <section
      id="platform-impact"
      className="relative z-10 overflow-hidden bg-[#F6F7FA] py-20 sm:py-24"
      aria-label="What we deliver for your team"
    >
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <div className="rounded-[28px] border border-black/[0.055] bg-white px-4 py-8 shadow-[0_20px_54px_-26px_rgba(34,70,212,0.1)] sm:px-8 sm:py-10">
          <StatsBand
            layout="divided"
            title="What we deliver for your team"
            description="Executive grade partnership from kickoff to floor wide adoption. Customer success that owns your outcomes, and a solutions team that wires SalesNest into the stack your operators already trust."
            stats={salesNestImpactStats}
          />
        </div>
      </div>
    </section>
  )
}
