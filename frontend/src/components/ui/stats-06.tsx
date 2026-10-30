'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { FastForward, MonitorSmartphone, TrendingUp, Users, type LucideIcon } from 'lucide-react'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'
import { cn } from '@/lib/utils'

const EASE = [0.19, 1, 0.22, 1] as const

function useCountUp(target: number, active: boolean, durationMs = 1100): number {
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (!active) {
      setValue(0)
      return
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setValue(target)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(target * eased)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [active, target, durationMs])

  return value
}

function useInView<T extends HTMLElement>(scrollRootRef?: RefObject<HTMLElement | null>) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const root = scrollRootRef?.current ?? document.querySelector<HTMLElement>('.cosmos-landing-root')

    const io = new IntersectionObserver(
      ([entry]) => {
        // Reveal once and stay revealed — re-triggering on every scroll in/out
        // snaps the cards back to their hidden state, which reads as flicker.
        if (entry?.isIntersecting) {
          setInView(true)
          io.disconnect()
        }
      },
      { root: root ?? undefined, threshold: 0.18 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [scrollRootRef])

  return { ref, inView }
}

function AnimatedStat({
  value,
  suffix = '',
  decimals = 0,
  active,
  delayMs = 0,
  className,
}: {
  value: number
  suffix?: string
  decimals?: number
  active: boolean
  delayMs?: number
  className?: string
}) {
  const [go, setGo] = useState(false)
  useEffect(() => {
    if (!active) {
      setGo(false)
      return
    }
    const t = window.setTimeout(() => setGo(true), delayMs)
    return () => window.clearTimeout(t)
  }, [active, delayMs])

  const n = useCountUp(value, go)
  const shown = decimals > 0 ? n.toFixed(decimals) : Math.round(n).toLocaleString()

  return (
    <span
      className={cn(
        'block font-[family-name:var(--font-display)] font-bold tabular-nums leading-none tracking-tight',
        className,
      )}
    >
      {shown}
      {suffix}
    </span>
  )
}

function rise(reduceMotion: boolean, inView: boolean, delay: number) {
  return {
    initial: reduceMotion ? false : { opacity: 0, y: 16, scale: 0.96 },
    animate: reduceMotion || inView ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 16, scale: 0.96 },
    transition: inView ? { duration: 0.65, delay, ease: EASE } : { duration: 0 },
  } as const
}

type StatTone = 'violet' | 'teal' | 'blue' | 'emerald'

const STAT_TONE: Record<StatTone, { metric: string; icon: string; hover: string }> = {
  violet: {
    metric: 'text-[#6247d6]',
    icon: 'bg-[#6247d6]/[0.08] text-[#6247d6] ring-[#6247d6]/15',
    hover: 'hover:border-[#6247d6]/30',
  },
  teal: {
    metric: 'text-[#0d8a7d]',
    icon: 'bg-[#0d8a7d]/[0.08] text-[#0d8a7d] ring-[#0d8a7d]/15',
    hover: 'hover:border-[#0d8a7d]/30',
  },
  blue: {
    metric: 'text-[#2f6fe0]',
    icon: 'bg-[#2f6fe0]/[0.08] text-[#2f6fe0] ring-[#2f6fe0]/15',
    hover: 'hover:border-[#2f6fe0]/30',
  },
  emerald: {
    metric: 'text-[#0a9b5c]',
    icon: 'bg-[#0a9b5c]/[0.08] text-[#0a9b5c] ring-[#0a9b5c]/15',
    hover: 'hover:border-[#0a9b5c]/30',
  },
}

type StatCardProps = {
  tone: StatTone
  icon: LucideIcon
  value: number
  suffix: string
  decimals?: number
  title: string
  body: string
  delay: number
  inView: boolean
  reduceMotion: boolean
}

function StatCard({
  tone,
  icon: Icon,
  value,
  suffix,
  decimals,
  title,
  body,
  delay,
  inView,
  reduceMotion,
}: StatCardProps) {
  const t = STAT_TONE[tone]
  return (
    <motion.article
      {...rise(reduceMotion, inView, delay)}
      className={cn(
        'group relative flex min-h-0 flex-col justify-between gap-4 overflow-hidden rounded-[1.25rem] border border-slate-200/80 bg-white p-[clamp(1.1rem,2.6vh,1.6rem)] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_36px_-28px_rgba(15,31,61,0.35)] transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-28px_rgba(15,31,61,0.35)] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        t.hover,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <AnimatedStat
          value={value}
          suffix={suffix}
          decimals={decimals}
          active={inView}
          delayMs={delay * 1000}
          className={cn('text-[clamp(2.1rem,min(3.6vw,6vh),3rem)]', t.metric)}
        />
        <span
          aria-hidden
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
            t.icon,
          )}
        >
          <Icon className="size-[1.05rem]" strokeWidth={1.9} />
        </span>
      </div>
      <div>
        <h3 className="text-[0.98rem] font-semibold leading-snug text-slate-900 sm:text-[1.02rem]">{title}</h3>
        <p className="mt-1 min-h-[3.25em] text-[0.84rem] leading-relaxed text-slate-500">{body}</p>
      </div>
    </motion.article>
  )
}

function RampBar({
  label,
  days,
  widthPct,
  barClass,
  labelClass,
  active,
  delay,
}: {
  label: string
  days: string
  widthPct: number
  barClass: string
  labelClass: string
  active: boolean
  delay: number
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn('text-[0.64rem] font-semibold uppercase tracking-[0.18em]', labelClass)}>{label}</span>
        <span className="font-[family-name:var(--font-display)] text-[0.95rem] font-bold tabular-nums text-slate-900">
          {days}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <motion.div
          className={cn('h-full rounded-full', barClass)}
          initial={{ width: 0 }}
          animate={{ width: active ? `${widthPct}%` : 0 }}
          transition={{ duration: 1, delay, ease: EASE }}
        />
      </div>
    </div>
  )
}

function FeaturedImpactCard({ inView, reduceMotion }: { inView: boolean; reduceMotion: boolean }) {
  return (
    <motion.article
      {...rise(reduceMotion, inView, 0.04)}
      className="relative flex min-h-0 flex-col overflow-hidden rounded-[1.5rem] border border-slate-200/80 bg-gradient-to-b from-[#f4f7fd] to-white p-[clamp(1.25rem,3vh,2rem)] text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_36px_-28px_rgba(15,31,61,0.35)] sm:col-span-2 md:col-span-1 md:row-span-2"
    >

      <div className="relative flex min-h-0 flex-1 flex-col">
        <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-2.5 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-slate-600 ring-1 ring-inset ring-slate-200">
          <span className="size-1.5 rounded-full bg-[var(--teal)]" />
          Flagship outcome
        </span>

        <AnimatedStat
          value={98}
          suffix="%"
          active={inView}
          delayMs={100}
          className="mt-[clamp(0.6rem,2vh,1.5rem)] text-[clamp(2.75rem,min(6.5vw,9vh),5.5rem)] text-[var(--teal)]"
        />
        <h3 className="mt-[clamp(0.5rem,1.4vh,0.9rem)] max-w-xs text-[1.05rem] font-semibold leading-snug sm:text-[1.15rem]">
          Of skill drills happen before the live call
        </h3>
        <p className="mt-1 text-[0.86rem] leading-relaxed text-slate-600">Practice comes off the book of business</p>

        <div className="mt-auto pt-[clamp(0.75rem,2.4vh,1.75rem)]">
          <div className="rounded-2xl bg-white p-[clamp(0.85rem,2vh,1rem)] ring-1 ring-inset ring-slate-200/80">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.9rem] font-semibold">Ramp compression</p>
                <p className="mt-0.5 text-[0.76rem] leading-snug text-slate-500">
                  Days to process fluency with Hatch vs without SalesNest
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[var(--teal)] px-2.5 py-1 text-[0.68rem] font-semibold text-white">
                58% faster
              </span>
            </div>
            <div className="mt-[clamp(0.6rem,1.8vh,0.9rem)] flex flex-col gap-[clamp(0.5rem,1.6vh,0.75rem)]">
              <RampBar
                label="Without SalesNest"
                days="90 days"
                widthPct={100}
                barClass="bg-slate-300/80"
                labelClass="text-slate-500"
                active={inView}
                delay={0.25}
              />
              <RampBar
                label="With Hatch"
                days="38 days"
                widthPct={42}
                barClass="bg-[var(--teal)]"
                labelClass="text-[var(--teal)]"
                active={inView}
                delay={0.5}
              />
            </div>
          </div>
        </div>
      </div>
    </motion.article>
  )
}

/**
 * Landing impact grid — SalesNest business outcomes vs teams training without a system.
 */
export function Stats() {
  const reduceMotion = useReducedMotion() ?? false
  const scrollRoot = useLandingScrollRoot()
  const { ref, inView } = useInView<HTMLDivElement>(scrollRoot)

  return (
    <div ref={ref} className="mx-auto flex w-full max-w-6xl min-h-0 flex-col gap-[clamp(1rem,3.2vh,2.25rem)]">
      <header className="shrink-0 text-center">
        <p className="reveal text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-[#2f6fe0] sm:text-[0.72rem]">
          The cost of waiting
        </p>
        <h2
          id="impact-heading"
          className="reveal reveal-delay-1 mx-auto mt-[clamp(0.5rem,1.6vh,1rem)] max-w-5xl font-[family-name:var(--font-display)] text-[clamp(1.6rem,min(3.6vw,5.2vh),3rem)] font-bold leading-[1.06] tracking-tight text-slate-900 text-balance"
        >
          What changes when practice stops living on <span className="text-[#2f6fe0]">live deals</span>
        </h2>
        <p className="reveal reveal-delay-2 mx-auto mt-[clamp(0.5rem,1.6vh,1rem)] max-w-2xl text-[0.92rem] leading-relaxed text-slate-600 text-pretty sm:text-[1rem]">
          Outcomes teams see when drills move ahead of pipeline, not after the quarter slips.
        </p>
      </header>

      <div className="grid min-h-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <FeaturedImpactCard inView={inView} reduceMotion={reduceMotion} />
        <StatCard
          tone="violet"
          icon={MonitorSmartphone}
          value={58}
          suffix="%"
          title="Faster time to process fluency"
          body="New and experienced reps hit the same standard sooner"
          delay={0.08}
          inView={inView}
          reduceMotion={reduceMotion}
        />
        <StatCard
          tone="teal"
          icon={FastForward}
          value={4}
          suffix="×"
          title="More coaching touchpoints"
          body="Without hiring more managers to sit every call"
          delay={0.14}
          inView={inView}
          reduceMotion={reduceMotion}
        />
        <StatCard
          tone="blue"
          icon={TrendingUp}
          value={35}
          suffix="%"
          title="Fewer forecast surprises"
          body="Hidden skill gaps surface in practice, not the pipeline"
          delay={0.2}
          inView={inView}
          reduceMotion={reduceMotion}
        />
        <StatCard
          tone="emerald"
          icon={Users}
          value={2.4}
          suffix="×"
          decimals={1}
          title="Discovery readiness"
          body="Before any rep, new or tenured, runs the hard conversation live"
          delay={0.26}
          inView={inView}
          reduceMotion={reduceMotion}
        />
      </div>
    </div>
  )
}

export default Stats
