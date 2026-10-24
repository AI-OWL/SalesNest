'use client'

import { useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { LandingSectionBackdrop } from '@/components/landing/LandingSectionBackdrop'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'
import Stats from '@/components/ui/stats-06'

/** Landing snap screen — business-impact numbers (“The cost of waiting”). */
export function ImpactStatsSection() {
  const sectionRef = useRef<HTMLElement>(null)
  const scrollRoot = useLandingScrollRoot()
  const reduceMotion = useReducedMotion() ?? false

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    container: scrollRoot,
    offset: ['start end', 'start 0.3'],
  })
  const sectionLift = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [28, 0])
  const sectionOpacity = useTransform(scrollYProgress, [0, 0.55], reduceMotion ? [1, 1] : [0.7, 1])

  return (
    <section
      ref={sectionRef}
      id="impact"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-hidden"
      aria-labelledby="impact-heading"
    >
      <LandingSectionBackdrop variant="signal" scrollProgress={reduceMotion ? undefined : scrollYProgress} />
      <div
        className="pointer-events-none absolute inset-x-0 top-[18%] z-[1] mx-auto h-[min(38vh,280px)] w-[min(92vw,680px)] bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.09)_0%,transparent_68%)]"
        aria-hidden
      />

      <motion.div
        style={{ y: sectionLift, opacity: sectionOpacity }}
        className="relative z-10 flex h-full min-h-0 w-full flex-col justify-center px-[clamp(12px,3.5vw,36px)] pb-[clamp(0.5rem,1.5vh,1rem)] pt-[calc(4rem+clamp(0.35rem,1.2vh,0.85rem))]"
      >
        <Stats />
      </motion.div>
    </section>
  )
}
