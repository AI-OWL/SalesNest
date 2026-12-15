'use client'

import { useRef, type RefObject } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, CircleCheck } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import {
  AmbientSpheres,
  EyebrowPill,
  LUMINOUS_PILL_CTA,
} from '@/components/landing/DribbblePrimitives'

const INCLUDED = [
  'Training tailored to your company and sales process',
  'Realistic voice practice for sales conversations',
  'Turn real sales conversations into training opportunities',
  'Create new training content in minutes',
  'Video supported lessons and training',
  'No setup or onboarding fees',
]

/**
 * Closing section: what every plan includes + Dribbble-inspired centered pre-footer CTA
 * ("Contacts" / "Get started" pill, scroll-illuminated two-tone heading, luminous blue pill CTA).
 */
export function PricingClose({
  scrollRootRef,
}: {
  scrollRootRef?: RefObject<HTMLElement | null>
}) {
  const ctaRef = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion() ?? false
  const { scrollYProgress } = useScroll({
    container: scrollRootRef,
    target: ctaRef,
    offset: ['start 0.92', 'center 0.55'],
  })
  const ctaScale = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [0.95, 1])
  const ctaY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [26, 0])
  const readyColor = useTransform(scrollYProgress, [0, 0.7], ['#B8BAC4', '#020202'])

  return (
    <section
      id="pricing"
      className="relative overflow-x-clip bg-[#F6F7FA] pb-16 pt-20 sm:pb-24 sm:pt-28"
    >
      <AmbientSpheres variant="balanced" />

      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-20 px-5 sm:px-8">
        {/* Included capabilities card */}
        <div className="rounded-[32px] border border-black/[0.055] bg-white p-8 shadow-[0_24px_60px_-26px_rgba(34,70,212,0.12)] sm:p-10 lg:p-12">
          <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
            <div>
              <EyebrowPill>What&apos;s included</EyebrowPill>
              <h2 className="mt-5 font-display text-[clamp(1.75rem,3.4vw,2.6rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-[#020202]">
                Built to perform.{' '}
                <span className="text-[#8E8F98]">Designed to scale.</span>
              </h2>
              <p className="mt-4 max-w-xl text-[0.96rem] leading-relaxed text-[#5F6063] sm:text-[1.02rem]">
                Every plan includes the core SalesNest platform. Pricing scales with usage, team size,
                and organizational needs, so SalesNest can grow from a single sales team to an entire
                organization.
              </p>
            </div>

            <ul className="grid gap-3 sm:grid-cols-2">
              {INCLUDED.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 rounded-2xl border border-black/[0.05] bg-[#F6F7FA] px-4 py-3.5 text-[0.86rem] leading-snug text-[#020202] transition-colors hover:border-[#4F9EE4]/30 hover:bg-white"
                >
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[#D8F79A] text-[#1A260D]">
                    <CircleCheck className="size-3.5" aria-hidden />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Centered Dribbble pre-footer CTA ("Ready to Get Started?" frame) */}
        <motion.div
          ref={ctaRef}
          style={{ scale: ctaScale, y: ctaY }}
          className="mx-auto flex max-w-2xl flex-col items-center py-6 text-center"
        >
          <EyebrowPill>Get started</EyebrowPill>
          <h3 className="mt-7 font-display text-[clamp(2rem,4.5vw,3.35rem)] font-semibold leading-[1.08] tracking-[-0.035em] text-[#020202] text-balance">
            <motion.span style={reduceMotion ? undefined : { color: readyColor }}>Ready</motion.span>{' '}
            to make performance repeatable?
          </h3>
          <p className="mx-auto mt-4 max-w-md text-[0.96rem] leading-relaxed text-[#5F6063]">
            Every deal starts with a walkthrough so the plan matches your rooftops, not a generic checkout.
          </p>
          <div className="mt-8 flex justify-center">
            <BookDemoButton className={LUMINOUS_PILL_CTA}>
              Book a discovery call
              <ArrowRight className="h-4 w-4" aria-hidden />
            </BookDemoButton>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
