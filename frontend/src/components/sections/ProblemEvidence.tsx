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
      className="relative z-10 flex h-full min-h-0 flex-col overflow-hidden bg-[color:var(--bg,#e8edf4)]"
      aria-labelledby="evidence-heading"
    >
      <header className="relative z-20 w-full shrink-0 px-[clamp(20px,4vw,48px)] pb-0 pt-[calc(3.75rem+clamp(0.5rem,1.6vh,1.1rem))]">
        <div className="mx-auto max-w-3xl text-center">
          <p className="font-mono text-[0.6rem] font-semibold uppercase tracking-[0.28em] text-[color:var(--blue)]">
            Problem statement
          </p>
          <h2
            id="evidence-heading"
            className="mt-1 font-[family-name:var(--font-display)] text-[clamp(1.15rem,2.2vw,1.6rem)] font-bold leading-[1.2] tracking-tight text-[color:var(--t1,#0f172a)] text-balance"
          >
            Selling breaks when the process only lives with some of the floor
          </h2>
          <p className="mt-1.5 text-[13px] leading-snug text-[color:var(--t3)] sm:text-sm">
            Reps invent the talk track. Managers coach who they can. Owners pay with ramp, churn, and missed number.
          </p>
        </div>
      </header>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden px-2 pb-2 pt-1.5 sm:px-4 lg:px-6">
        <Features />
      </div>
    </section>
  )
}
