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
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-hidden bg-[#f8fafc]"
      aria-labelledby="evidence-heading"
    >
      <div className="pointer-events-none absolute inset-0 bg-[#f8fafc]" aria-hidden>
        <div
          className="absolute -left-[20%] top-[12%] h-[min(48vh,380px)] w-[min(55vw,480px)] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.08)_0%,transparent_70%)]"
        />
        <div
          className="absolute -right-[14%] bottom-[8%] h-[min(42vh,340px)] w-[min(50vw,420px)] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(148,163,184,0.12)_0%,transparent_72%)]"
        />
      </div>

      <div className="relative z-10 flex h-full max-h-full w-full min-h-0 flex-col px-[clamp(1.25rem,4vw,2.75rem)] pb-[clamp(1rem,2.5vh,1.75rem)] pt-[calc(4rem+clamp(0.75rem,2vh,1.35rem))]">
        <header className="w-full shrink-0">
          <div className="mx-auto max-w-4xl text-center">
            <p
              className="reveal reveal-delay-1 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-[#3b82f6] sm:text-[0.75rem]"
            >
              Problem statement
            </p>
            <h2
              id="evidence-heading"
              className="reveal reveal-delay-2 mt-2.5 font-[family-name:var(--font-display)] text-[clamp(1.55rem,3.2vw,2.35rem)] font-bold leading-[1.12] tracking-tight text-slate-900 text-balance"
            >
              Selling breaks when the process only lives with some of the floor
            </h2>
            <p className="reveal reveal-delay-3 mx-auto mt-2 max-w-2xl text-[0.95rem] leading-relaxed text-slate-600 sm:text-base">
              Reps invent the talk track. Managers coach who they can. Owners pay with ramp, churn, and
              missed number.
            </p>
          </div>
        </header>

        <div className="reveal reveal-delay-4 relative mt-5 flex min-h-0 flex-1 flex-col overflow-hidden sm:mt-6">
          <Features />
        </div>
      </div>
    </section>
  )
}
