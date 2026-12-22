'use client'

import { useRef } from 'react'
import { useReducedMotion, useScroll } from 'framer-motion'
import { Features } from '@/components/ui/features-8'
import { LandingSectionBackdrop } from '@/components/landing/LandingSectionBackdrop'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'

/**
 * Landing section 2 — problem statement for reps, managers, owners.
 * Sized to one snap viewport (no nested page scroll that breaks one-scroll-one-section).
 */
export function ProblemEvidence() {
  const sectionRef = useRef<HTMLElement>(null)
  const scrollRoot = useLandingScrollRoot()
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    container: scrollRoot,
    offset: ['start end', 'start 0.25'],
  })

  return (
    <section
      ref={sectionRef}
      id="evidence"
      className="relative z-10 flex h-full min-h-0 flex-col overflow-hidden"
      aria-labelledby="evidence-heading"
    >
      <LandingSectionBackdrop variant="signal" scrollProgress={reduceMotion ? undefined : scrollYProgress} />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-[8%] z-[1] mx-auto h-[min(42vh,340px)] w-[min(94vw,760px)] bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--blue)_12%,transparent)_0%,transparent_68%)]"
      />
      <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden px-[clamp(1rem,3.5vw,2.5rem)] pb-[clamp(0.75rem,2vh,1.5rem)] pt-[calc(3.75rem+clamp(0.35rem,1.2vh,0.75rem))]">
        <div className="mx-auto flex h-full min-h-0 w-full max-w-5xl flex-col justify-center gap-[clamp(0.75rem,2vh,1.5rem)]">
          <header className="shrink-0 text-center">
            <p className="reveal text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-[color:var(--blue)] sm:text-[0.7rem]">
              Problem
            </p>
            <h2
              id="evidence-heading"
              className="reveal reveal-delay-1 mt-[clamp(0.35rem,1.2vh,0.75rem)] font-[family-name:var(--font-display)] text-[clamp(1.35rem,min(3.2vw,4.4vh),2.55rem)] font-bold leading-[1.08] tracking-tight text-[color:var(--t1)] text-balance"
            >
              Selling breaks when the process only lives with some of the floor
            </h2>
            <p className="reveal reveal-delay-2 mx-auto mt-[clamp(0.35rem,1.1vh,0.7rem)] max-w-xl text-[0.85rem] leading-relaxed text-[color:var(--t2)] text-pretty sm:text-[0.92rem]">
              Reps invent the talk track. Managers coach who they can. Owners pay with ramp, churn, and
              missed number.
            </p>
          </header>

          <div className="reveal reveal-delay-3 flex w-full min-h-0 shrink-0 flex-col items-center justify-center">
            <Features scrollRootRef={scrollRoot} />
          </div>
        </div>
      </div>
    </section>
  )
}
