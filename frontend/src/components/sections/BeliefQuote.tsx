'use client'

import { useRef, type RefObject } from 'react'
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion'
import { Headphones, Sparkles } from 'lucide-react'
import { EyebrowPill } from '@/components/landing/DribbblePrimitives'

type StatementToken =
  | { kind: 'word'; text: string }
  | { kind: 'badge'; tone: 'blue' | 'lime' }

const TOKENS: StatementToken[] = [
  { kind: 'word', text: 'Great' },
  { kind: 'word', text: 'selling' },
  { kind: 'badge', tone: 'blue' },
  { kind: 'word', text: "shouldn't" },
  { kind: 'word', text: 'stop' },
  { kind: 'word', text: 'at' },
  { kind: 'word', text: 'onboarding.' },
  { kind: 'word', text: 'It' },
  { kind: 'word', text: 'should' },
  { kind: 'word', text: 'be' },
  { kind: 'word', text: 'the' },
  { kind: 'word', text: 'process,' },
  { kind: 'word', text: 'trained' },
  { kind: 'word', text: 'and' },
  { kind: 'badge', tone: 'lime' },
  { kind: 'word', text: 'practiced' },
  { kind: 'word', text: 'by' },
  { kind: 'word', text: 'every' },
  { kind: 'word', text: 'rep' },
  { kind: 'word', text: 'on' },
  { kind: 'word', text: 'the' },
  { kind: 'word', text: 'floor.' },
]

function ScrollWord({
  text,
  progress,
  start,
  end,
  reduceMotion,
}: {
  text: string
  progress: MotionValue<number>
  start: number
  end: number
  reduceMotion: boolean
}) {
  const color = useTransform(progress, [start, end], ['#B8BAC4', '#020202'])
  const y = useTransform(progress, [start, end], reduceMotion ? [0, 0] : [14, 0])
  const opacity = useTransform(progress, [start, end], reduceMotion ? [1, 1] : [0.42, 1])

  return (
    <motion.span
      style={reduceMotion ? undefined : { color, y, opacity }}
      className="inline-block will-change-transform"
    >
      {text}
    </motion.span>
  )
}

function ScrollBadge({
  tone,
  progress,
  start,
  end,
  reduceMotion,
}: {
  tone: 'blue' | 'lime'
  progress: MotionValue<number>
  start: number
  end: number
  reduceMotion: boolean
}) {
  const scale = useTransform(progress, [start, end], reduceMotion ? [1, 1] : [0.65, 1])
  const opacity = useTransform(progress, [start, end], reduceMotion ? [1, 1] : [0.25, 1])

  return (
    <motion.span
      aria-hidden
      style={reduceMotion ? undefined : { scale, opacity }}
      className={
        tone === 'blue'
          ? 'mx-1 inline-flex size-[0.95em] -translate-y-[0.06em] items-center justify-center rounded-full bg-[linear-gradient(135deg,#6EA8FE_0%,#2246D4_100%)] text-white shadow-[0_10px_24px_-6px_rgba(34,70,212,0.55)] align-middle'
          : 'mx-1 inline-flex size-[0.95em] -translate-y-[0.06em] items-center justify-center rounded-full bg-[#D8F79A] text-[#2246D4] shadow-[0_10px_24px_-6px_rgba(155,224,77,0.55)] align-middle'
      }
    >
      {tone === 'blue' ? (
        <Sparkles className="size-[0.52em]" strokeWidth={2.2} />
      ) : (
        <Headphones className="size-[0.52em]" strokeWidth={2.2} />
      )}
    </motion.span>
  )
}

/**
 * Sticky scroll-driven kinetic statement matching Dribbble 1.8s:
 * words illuminate from silver to black on scroll, inline blue/lime badges pop in,
 * and soft 3D matte white spheres parallax at opposite speeds.
 */
export function BeliefQuote({
  scrollRootRef,
}: {
  scrollRootRef?: RefObject<HTMLElement | null>
}) {
  const sectionRef = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion() ?? false

  const { scrollYProgress } = useScroll({
    container: scrollRootRef,
    target: sectionRef,
    offset: ['start end', 'end start'],
  })

  const leftSphereY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [120, -120])
  const rightSphereY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [-100, 130])
  const subcopyOpacity = useTransform(scrollYProgress, [0.46, 0.62], reduceMotion ? [1, 1] : [0, 1])
  const subcopyY = useTransform(scrollYProgress, [0.46, 0.62], reduceMotion ? [0, 0] : [18, 0])

  return (
    <section
      ref={sectionRef}
      id="belief"
      className={
        reduceMotion
          ? 'relative z-10 overflow-hidden bg-[#F6F7FA] py-24'
          : 'relative z-10 min-h-[165vh] bg-[#F6F7FA]'
      }
      aria-labelledby="belief-heading"
    >
      <div
        className={
          reduceMotion
            ? 'relative mx-auto flex max-w-4xl flex-col items-center px-6 text-center'
            : 'sticky top-0 flex min-h-screen w-full flex-col items-center justify-center overflow-hidden px-6 py-24 text-center'
        }
      >
        {/* Opposite-speed parallax 3D matte white/lavender spheres */}
        <motion.div
          aria-hidden
          style={{ y: leftSphereY }}
          className="pointer-events-none absolute -left-24 bottom-[8%] size-[20rem] rounded-full sm:size-[26rem]"
        >
          <div
            className="size-full rounded-full"
            style={{
              background: 'radial-gradient(circle at 35% 30%, #FFFFFF 0%, #F4F3F9 52%, #E6E4EE 100%)',
              boxShadow: 'inset -18px -24px 48px rgba(162, 162, 168, 0.14)',
            }}
          />
        </motion.div>
        <motion.div
          aria-hidden
          style={{ y: rightSphereY }}
          className="pointer-events-none absolute -right-24 top-[12%] size-[18rem] rounded-full sm:size-[25rem]"
        >
          <div
            className="size-full rounded-full"
            style={{
              background: 'radial-gradient(circle at 32% 28%, #FFFFFF 0%, #F5F5FA 56%, #E6E4EE 100%)',
              boxShadow: 'inset -16px -22px 44px rgba(162, 162, 168, 0.14)',
            }}
          />
        </motion.div>

        <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center">
          <EyebrowPill>We believe</EyebrowPill>

          <h2
            id="belief-heading"
            className="mt-8 flex flex-wrap items-center justify-center gap-x-[0.26em] gap-y-[0.14em] font-display text-[clamp(1.75rem,4.1vw,3.35rem)] font-semibold leading-[1.18] tracking-[-0.032em] text-[#020202]"
          >
            {TOKENS.map((tok, i) => {
              const start = 0.16 + (i / TOKENS.length) * 0.34
              const end = Math.min(0.62, start + 0.08)
              if (tok.kind === 'badge') {
                return (
                  <ScrollBadge
                    key={`badge-${i}`}
                    tone={tok.tone}
                    progress={scrollYProgress}
                    start={start}
                    end={end}
                    reduceMotion={reduceMotion}
                  />
                )
              }
              return (
                <ScrollWord
                  key={`${tok.text}-${i}`}
                  text={tok.text}
                  progress={scrollYProgress}
                  start={start}
                  end={end}
                  reduceMotion={reduceMotion}
                />
              )
            })}
          </h2>

          <motion.p
            style={reduceMotion ? undefined : { opacity: subcopyOpacity, y: subcopyY }}
            className="mt-8 max-w-2xl text-[0.98rem] leading-relaxed text-[#5F6063] sm:text-[1.06rem]"
          >
            SalesNest turns your process into training and voice practice for new hires,
            experienced sellers, and everyone in between, before hard calls cost pipeline.
          </motion.p>
        </div>
      </div>
    </section>
  )
}
