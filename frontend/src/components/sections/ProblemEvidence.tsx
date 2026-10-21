'use client'

import { Features } from '@/components/ui/features-8'

/**
 * Landing section 2 — problem statement for reps, managers, owners, admins.
 * Fits one snap viewport: no inner vertical scroll.
 */
export function ProblemEvidence() {
  return (
    <section
      id="evidence"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-hidden bg-[#f4f7fc]"
      aria-labelledby="evidence-heading"
    >
      <div className="flex h-full max-h-full w-full min-h-0 flex-col px-[clamp(1.25rem,4vw,2.75rem)] pb-[clamp(1rem,2.5vh,1.75rem)] pt-[calc(4rem+clamp(0.75rem,2vh,1.35rem))]">
        <header className="relative z-20 w-full shrink-0">
          <div className="mx-auto max-w-4xl text-center">
            <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-[#4f8ef7] sm:text-[0.75rem]">
              Problem statement
            </p>
            <h2
              id="evidence-heading"
              className="mt-2.5 font-[family-name:var(--font-display)] text-[clamp(1.55rem,3.2vw,2.35rem)] font-bold leading-[1.12] tracking-tight text-slate-900 text-balance"
            >
              Selling breaks when the process only lives with some of the floor
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-[0.95rem] leading-relaxed text-slate-600 sm:text-base">
              Reps invent the talk track. Managers coach who they can. Owners pay with ramp, churn, and
              missed number.
            </p>
          </div>
        </header>

        <div className="relative z-10 mt-5 flex min-h-0 flex-1 flex-col overflow-hidden sm:mt-6">
          <Features />
        </div>
      </div>
    </section>
  )
}
