'use client'

import { useRef } from 'react'
import { useReducedMotion, useScroll } from 'framer-motion'
import { Features } from '@/components/ui/features-8'
import { LandingSectionBackdrop } from '@/components/landing/LandingSectionBackdrop'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'

/**
 * Landing section 2 — problem statement for reps, managers, owners, admins.
 * Sized to fit one snap viewport; on very short screens it scrolls inside rather than clipping copy.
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
        className="pointer-events-none absolute inset-x-0 top-[8%] z-[1] mx-auto h-[min(42vh,340px)] w-[min(94vw,760px)] bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.1)_0%,transparent_68%)]"
      />
      <div className="relative flex h-full min-h-0 w-full flex-col overflow-y-auto px-[clamp(1.25rem,4vw,2.75rem)] pb-[clamp(1.5rem,4vh,3rem)] pt-[calc(4rem+clamp(0.5rem,1.6vh,1rem))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="my-auto mx-auto flex w-full max-w-5xl flex-col gap-[clamp(1.5rem,3.6vh,2.75rem)]">
          <header className="text-center">
            <p className="reveal text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-[#2f6fe0] sm:text-[0.72rem]">
              Problem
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

          <Features />
        </div>
      </div>
    </section>
  )
}
