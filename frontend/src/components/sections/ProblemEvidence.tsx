'use client'

import { Features } from '@/components/ui/features-8'

/**
 * Landing section 2 — problem statement for reps, managers, owners, admins.
 * Sized to fit one snap viewport; on very short screens it scrolls inside rather than clipping copy.
 */
export function ProblemEvidence() {
  return (
    <section
      id="evidence"
      className="relative z-10 flex h-full min-h-0 flex-col overflow-hidden bg-[#f4f7fc]"
      aria-labelledby="evidence-heading"
    >
      <div className="flex h-full min-h-0 w-full flex-col overflow-y-auto px-[clamp(1.25rem,4vw,2.75rem)] pb-[clamp(0.75rem,2.5vh,2rem)] pt-[calc(4rem+clamp(0.5rem,2vh,1.75rem))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="my-auto flex w-full flex-col gap-[clamp(0.9rem,2.6vh,2.25rem)]">
          <header className="mx-auto max-w-3xl text-center">
            <p className="reveal text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-[#2f6fe0] sm:text-[0.72rem]">
              Problem statement
            </p>
            <h2
              id="evidence-heading"
              className="reveal reveal-delay-1 mt-[clamp(0.5rem,1.6vh,1rem)] font-[family-name:var(--font-display)] text-[clamp(1.6rem,min(3.6vw,5.2vh),3rem)] font-bold leading-[1.06] tracking-tight text-slate-900 text-balance"
            >
              Selling breaks when the process only lives with some of the floor
            </h2>
            <p className="reveal reveal-delay-2 mx-auto mt-[clamp(0.5rem,1.6vh,1rem)] max-w-xl text-[0.92rem] leading-relaxed text-slate-600 text-pretty sm:text-[1rem]">
              Reps invent the talk track. Managers coach who they can. Owners pay with ramp, churn, and
              missed number.
            </p>
          </header>

          <div className="reveal reveal-delay-3">
            <Features />
          </div>
        </div>
      </div>
    </section>
  )
}
