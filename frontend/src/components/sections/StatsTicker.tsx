'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  animate,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion'

type StatDef = {
  id: string
  endValue: number
  suffix: string
  label: string
  duration?: number
}

const STATS: StatDef[] = [
  { id: 'onboard', endValue: 3, suffix: '×', label: 'Faster onboarding', duration: 1.1 },
  { id: 'train', endValue: 94, suffix: '%', label: 'Training completion', duration: 1.35 },
  { id: 'reps', endValue: 12, suffix: 'k+', label: 'Reps trained', duration: 1.25 },
  { id: 'dna', endValue: 48, suffix: 'h', label: 'DNA to first session', duration: 1.2 },
  { id: 'close', endValue: 23, suffix: '%', label: 'Avg close rate lift', duration: 1.3 },
  { id: 'ent', endValue: 500, suffix: '+', label: 'Enterprise teams', duration: 1.5 },
]

function useCountUp(target: number, enabled: boolean, delayMs: number, duration: number, instant: boolean) {
  const [value, setValue] = useState(0)
  const animRef = useRef<ReturnType<typeof animate> | null>(null)

  useLayoutEffect(() => {
    if (enabled && instant) setValue(target)
  }, [enabled, instant, target])

  useEffect(() => {
    if (!enabled) {
      setValue(0)
      return
    }
    if (instant) return

    let cancelled = false

    const timeoutId = window.setTimeout(() => {
      animRef.current?.stop()
      animRef.current = animate(0, target, {
        duration,
        ease: [0.16, 1, 0.3, 1],
        onUpdate: (v) => {
          if (!cancelled) setValue(v)
        },
      })
    }, delayMs)

    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
      animRef.current?.stop()
      animRef.current = null
    }
  }, [enabled, target, delayMs, duration, instant])

  return value
}

function StatValue({
  endValue,
  suffix,
  active,
  delayMs,
  duration,
  instant,
}: {
  endValue: number
  suffix: string
  active: boolean
  delayMs: number
  duration: number
  instant: boolean
}) {
  const v = useCountUp(endValue, active, delayMs, duration, instant)
  const shown = instant && active ? endValue : Math.round(v)
  return (
    <span className="font-[family-name:var(--font-display)] text-[clamp(1.5rem,4vw,1.75rem)] font-extrabold tracking-[-0.04em] text-[#F2F2F7] md:text-[28px]">
      {shown}
      {suffix ? <span className="text-[#4F8EF7]">{suffix}</span> : null}
    </span>
  )
}

const containerVariants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.09, delayChildren: 0.06 },
  },
}

const cellVariants = {
  hidden: { opacity: 0, y: 22, filter: 'blur(6px)' },
  show: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] as const },
  },
}

export function StatsTicker() {
  const sectionRef = useRef<HTMLElement>(null)
  const inView = useInView(sectionRef, { once: true, margin: '-10% 0px' })
  const reduceMotion = useReducedMotion()

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.92', 'end 0.08'],
  })

  const xTarget = useTransform(scrollYProgress, [0, 0.5, 1], reduceMotion ? ['0%', '0%', '0%'] : ['2.8%', '0%', '-2.8%'])
  const x = useSpring(xTarget, {
    stiffness: reduceMotion ? 400 : 64,
    damping: reduceMotion ? 80 : 22,
    mass: 0.35,
  })

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden border-y border-white/[0.07] bg-[#1C1C1F]"
      aria-label="Key outcomes"
    >
      <div className="relative mx-auto w-full max-w-[min(100%,144rem)] px-2 sm:px-4 lg:px-8">
        <motion.div
          className="grid grid-cols-2 gap-px bg-white/[0.07] sm:grid-cols-3 xl:grid-cols-6"
          style={{ x }}
          variants={containerVariants}
          initial="hidden"
          animate={inView ? 'show' : 'hidden'}
        >
          {STATS.map((item, index) => (
            <motion.div
              key={item.id}
              variants={cellVariants}
              className="flex min-h-[92px] flex-col justify-center gap-1.5 bg-[#1C1C1F] px-4 py-5 sm:min-h-0 sm:flex-row sm:items-center sm:gap-3 sm:px-5 sm:py-6"
            >
              <StatValue
                endValue={item.endValue}
                suffix={item.suffix}
                active={inView}
                delayMs={reduceMotion ? 0 : 140 + index * 100}
                duration={reduceMotion ? 0 : item.duration ?? 1.2}
                instant={!!reduceMotion}
              />
              <span className="max-w-[11rem] text-left text-[11px] font-light leading-snug text-[#8E8E9A] sm:max-w-[10.5rem] sm:text-[13px] xl:max-w-none">
                {item.label}
              </span>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
