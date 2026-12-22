'use client'

import DotPattern from '@/components/ui/dot-pattern-1'

/**
 * Landing section 4 — product belief with dot pattern frame.
 * Thesis: great selling is the process — trained by every rep, not only new hires.
 */
export function BeliefQuote() {
  return (
    <section
      id="belief"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto"
      aria-labelledby="belief-heading"
    >
      <div className="mx-auto w-full max-w-7xl px-[clamp(16px,4vw,56px)] py-[clamp(2rem,6vh,4rem)] pt-[calc(4rem+clamp(1rem,2.5vh,1.75rem))]">
        <div className="reveal relative flex flex-col items-center border border-[#4f8ef7]/70 bg-white/40">
          <DotPattern width={5} height={5} className="opacity-70" />

          <div className="absolute -left-1.5 -top-1.5 h-3 w-3 bg-[#4f8ef7]" aria-hidden />
          <div className="absolute -bottom-1.5 -left-1.5 h-3 w-3 bg-[#4f8ef7]" aria-hidden />
          <div className="absolute -right-1.5 -top-1.5 h-3 w-3 bg-[#4f8ef7]" aria-hidden />
          <div className="absolute -bottom-1.5 -right-1.5 h-3 w-3 bg-[#4f8ef7]" aria-hidden />

          <div className="relative z-20 mx-auto w-full max-w-5xl rounded-[40px] px-5 py-8 sm:px-8 md:p-10 xl:px-12 xl:py-16">
            <p className="reveal text-xs font-medium uppercase tracking-[0.18em] text-[#4f8ef7] md:text-sm lg:text-base xl:text-lg">
              We believe
            </p>

            <div
              id="belief-heading"
              className="reveal reveal-delay-1 mt-3 font-[family-name:var(--font-display)] text-[clamp(1.45rem,4.2vw,4.75rem)] leading-[1.12] tracking-tight text-[color:var(--text,#0f172a)]"
            >
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 md:gap-x-2.5 lg:gap-x-3.5">
                <span className="font-semibold">Great selling</span>
                <span className="font-light text-slate-600">shouldn&apos;t stop</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 md:gap-x-2.5 lg:gap-x-3.5">
                <span className="font-light text-slate-600">at onboarding.</span>
              </div>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5 gap-y-0 md:mt-4 md:gap-x-2.5 lg:gap-x-3.5">
                <span className="font-light text-slate-600">It should be</span>
                <span className="font-semibold">the process,</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 md:gap-x-2.5 lg:gap-x-3.5">
                <span className="font-semibold">trained</span>
                <span className="font-light text-slate-600">and</span>
                <span className="font-semibold">practiced</span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0 md:gap-x-2.5 lg:gap-x-3.5">
                <span className="font-light text-slate-600">by every rep on the floor.</span>
              </div>
            </div>

            <p className="reveal reveal-delay-2 mt-6 max-w-xl text-sm leading-relaxed text-slate-500 md:mt-8 md:text-base">
              SalesNest turns your process into training and voice practice for new hires,
              experienced sellers, and everyone in between, before hard calls cost pipeline.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
