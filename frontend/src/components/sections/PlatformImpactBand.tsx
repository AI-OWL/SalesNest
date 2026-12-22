'use client'

import StatsBand from '@/components/ui/stats-band'
import { stats as salesNestImpactStats } from '@/components/ui/stats-band-utils/stats-band-data'

/**
 * Landing snap screen after Platform — partnership and service delivery numbers.
 */
export function PlatformImpactBand() {
  return (
    <section
      id="platform-impact"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto bg-[#f4f7fc]"
      aria-label="What we deliver for your team"
    >
      <div className="reveal w-full pt-[calc(4rem+clamp(0.5rem,1.5vh,1rem))]">
        <StatsBand
          layout="divided"
          title="What we deliver for your team"
          description="Executive grade partnership from kickoff to floor wide adoption. Customer success that owns your outcomes, and a solutions team that wires SalesNest into the stack your operators already trust."
          stats={salesNestImpactStats}
        />
      </div>
    </section>
  )
}
