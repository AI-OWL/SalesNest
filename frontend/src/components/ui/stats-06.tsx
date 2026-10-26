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
    if (!active) return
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

function useInViewOnce<T extends HTMLElement>(scrollRootRef?: RefObject<HTMLElement | null>) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || inView) return

    const root = scrollRootRef?.current ?? document.querySelector<HTMLElement>('.cosmos-landing-root')

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true)
          io.disconnect()
        }
      },
      { root: root ?? undefined, threshold: 0.18 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [inView, scrollRootRef])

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
    if (!active) return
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
    initial: reduceMotion ? false : { opacity: 0, y: 18 },
    animate: inView ? { opacity: 1, y: 0 } : undefined,
    transition: { duration: 0.6, delay, ease: EASE },
  } as const
}

type StatTone = 'violet' | 'teal' | 'amber' | 'rose'

const STAT_TONE: Record<StatTone, { metric: string; icon: string; hover: string }> = {
  violet: {
    metric: 'text-violet-600',
    icon: 'bg-violet-50 text-violet-600 ring-violet-200/70 group-hover:bg-violet-600 group-hover:text-white',
    hover: 'hover:border-violet-300/60',
  },
  teal: {
    metric: 'text-teal-600',
    icon: 'bg-teal-50 text-teal-600 ring-teal-200/70 group-hover:bg-teal-600 group-hover:text-white',
    hover: 'hover:border-teal-300/60',
  },
  amber: {
    metric: 'text-amber-500',
    icon: 'bg-amber-50 text-amber-600 ring-amber-200/70 group-hover:bg-amber-500 group-hover:text-white',
    hover: 'hover:border-amber-300/60',
  },
  rose: {
    metric: 'text-rose-500',
    icon: 'bg-rose-50 text-rose-500 ring-rose-200/70 group-hover:bg-rose-500 group-hover:text-white',
    hover: 'hover:border-rose-300/60',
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
            'flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset transition-colors duration-300',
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
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#2f6fe0]/10">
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
      className="relative flex min-h-0 flex-col overflow-hidden rounded-[1.5rem] border border-[#4f8ef7]/20 bg-gradient-to-br from-[#cfe1ff] via-[#e6f0ff] to-[#f7faff] p-[clamp(1.25rem,3vh,2rem)] text-slate-900 shadow-[0_28px_56px_-36px_rgba(47,111,224,0.55)] sm:col-span-2 md:col-span-1 md:row-span-2"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-white/70 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-28 -left-16 size-64 rounded-full bg-[#4f8ef7]/20 blur-3xl"
      />

      <div className="relative flex min-h-0 flex-1 flex-col">
        <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/80 px-2.5 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-[#2f6fe0] ring-1 ring-inset ring-[#4f8ef7]/20">
          <span className="size-1.5 rounded-full bg-[#4f8ef7] shadow-[0_0_8px_rgba(79,142,247,0.8)]" />
          Flagship outcome
        </span>

        <AnimatedStat
          value={98}
          suffix="%"
          active={inView}
          delayMs={100}
          className="mt-[clamp(0.6rem,2vh,1.5rem)] text-[clamp(2.75rem,min(6.5vw,9vh),5.5rem)] text-[#2f6fe0]"
        />
        <h3 className="mt-[clamp(0.5rem,1.4vh,0.9rem)] max-w-xs text-[1.05rem] font-semibold leading-snug sm:text-[1.15rem]">
          Of skill drills happen before the live call
        </h3>
        <p className="mt-1 text-[0.86rem] leading-relaxed text-slate-600">Practice comes off the book of business</p>

        <div className="mt-auto pt-[clamp(0.75rem,2.4vh,1.75rem)]">
          <div className="rounded-2xl bg-white/75 p-[clamp(0.85rem,2vh,1rem)] shadow-[0_8px_24px_-16px_rgba(47,111,224,0.4)] ring-1 ring-inset ring-white backdrop-blur-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.9rem] font-semibold">Ramp compression</p>
                <p className="mt-0.5 text-[0.76rem] leading-snug text-slate-500">
                  Days to process fluency with Hatch vs without SalesNest
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[#2f6fe0] px-2.5 py-1 text-[0.68rem] font-bold text-white shadow-[0_8px_20px_-8px_rgba(47,111,224,0.8)]">
                58% faster
              </span>
            </div>
            <div className="mt-[clamp(0.6rem,1.8vh,0.9rem)] flex flex-col gap-[clamp(0.5rem,1.6vh,0.75rem)]">
              <RampBar
                label="Without SalesNest"
                days="90 days"
                widthPct={100}
                barClass="bg-slate-300"
                labelClass="text-slate-500"
                active={inView}
                delay={0.25}
              />
              <RampBar
                label="With Hatch"
                days="38 days"
                widthPct={42}
                barClass="bg-gradient-to-r from-[#2f6fe0] to-[#7fb0ff]"
                labelClass="text-[#2f6fe0]"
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
  const { ref, inView } = useInViewOnce<HTMLDivElement>(scrollRoot)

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
          tone="amber"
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
          tone="rose"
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
