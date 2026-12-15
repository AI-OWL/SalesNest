'use client'

import StatsBand from '@/components/ui/stats-band'
import { stats as salesNestImpactStats } from '@/components/ui/stats-band-utils/stats-band-data'
import { EyebrowPill } from '@/components/landing/DribbblePrimitives'

/**
 * Partnership and service delivery numbers on crisp white architectural card.
 */
export function PlatformImpactBand() {
  return (
    <section
      id="platform-impact"
      className="relative z-10 overflow-x-clip bg-[#F6F7FA] py-20 sm:py-28"
      aria-label="What we deliver for your team"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center px-5 sm:px-8">
        <header className="mx-auto mb-10 max-w-2xl text-center">
          <EyebrowPill>Impact</EyebrowPill>
          <h2 className="mt-6 font-display text-[clamp(1.85rem,4vw,3.05rem)] font-semibold leading-[1.1] tracking-[-0.032em] text-[#020202] text-balance">
            What we deliver{' '}
            <span className="text-[#8E8F98]">for your team</span>
          </h2>
          <p className="mt-4 text-[0.96rem] leading-relaxed text-[#5F6063] sm:text-[1.02rem]">
            Executive grade partnership from kickoff to floor wide adoption. Customer success that
            owns your outcomes, and a solutions team that wires SalesNest into the stack your
            operators already trust.
          </p>
        </header>

        <div className="w-full rounded-[32px] border border-black/[0.055] bg-white px-5 py-8 shadow-[0_24px_60px_-26px_rgba(34,70,212,0.12)] sm:px-8 sm:py-10">
          <StatsBand
            layout="divided"
            stats={salesNestImpactStats}
          />
        </div>
      </div>
    </section>
  )
}
