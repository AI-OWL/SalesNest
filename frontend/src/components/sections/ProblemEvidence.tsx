'use client'

import type { RefObject } from 'react'
import { Features } from '@/components/ui/features-8'
import { EyebrowPill } from '@/components/landing/DribbblePrimitives'

/**
 * Problem section — styled with the Dribbble 01–06 numbered split layout:
 * centered pill eyebrow, two-tone geometric display heading, and numbered list paired with a crisp white showcase card.
 */
export function ProblemEvidence({
  scrollRootRef,
}: {
  scrollRootRef?: RefObject<HTMLElement | null>
}) {
  return (
    <section
      id="evidence"
      className="relative z-10 overflow-x-clip bg-[#F6F7FA] py-20 sm:py-28"
      aria-labelledby="evidence-heading"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center px-5 sm:px-8">
        <header className="mx-auto max-w-3xl text-center">
          <EyebrowPill>Problem</EyebrowPill>
          <h2
            id="evidence-heading"
            className="mt-6 font-display text-[clamp(1.75rem,3.8vw,3.1rem)] font-semibold leading-[1.12] tracking-[-0.032em] text-[#020202] text-balance"
          >
            Selling breaks when{' '}
            <span className="text-[#8E8F98]">the process only lives</span> with some of the floor
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-[0.96rem] leading-relaxed text-[#5F6063] text-pretty sm:text-[1.02rem]">
            Reps invent the talk track. Managers coach who they can. Owners pay with ramp, churn, and
            missed number.
          </p>
        </header>

        <div className="mt-12 w-full">
          <Features scrollRootRef={scrollRootRef} />
        </div>
      </div>
    </section>
  )
}
