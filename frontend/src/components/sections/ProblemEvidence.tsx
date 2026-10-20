'use client'

import { FeatureBento } from '@/components/ui/feature-bento'

/**
 * Landing section 2 — sourced evidence of the real cost.
 * Header stays clear of the fixed nav; body fills the remaining snap height.
 */
export function ProblemEvidence() {
  return (
    <section
      id="evidence"
      className="relative z-10 flex h-full min-h-0 flex-col overflow-hidden bg-white"
      aria-labelledby="evidence-heading"
    >
      <header className="relative z-20 w-full shrink-0 bg-white px-[clamp(16px,4vw,40px)] pb-3 pt-[calc(4rem+clamp(1.5rem,3.5vh,2.5rem))]">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-mono text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-[#2563eb]">
            The real cost
          </p>
          <h2
            id="evidence-heading"
            className="mt-2 font-[family-name:var(--font-display)] text-[clamp(1.25rem,2.4vw,1.85rem)] font-bold leading-[1.2] tracking-tight text-[color:var(--text,#0f172a)] text-balance"
          >
            Great selling fails when the process only lives with some of the floor
          </h2>
          <p className="mt-2 text-[13px] leading-snug text-slate-500 sm:text-sm">
            New hires, veterans, and everyone in between miss quota when practice stays tribal.
          </p>
        </div>
      </header>

      <div className="relative z-10 min-h-0 flex-1 overflow-y-auto pb-[clamp(0.5rem,1.5vh,1rem)]">
        <FeatureBento compact />
      </div>
    </section>
  )
}
