'use client'

import { useEffect, useRef, useState, type SVGProps } from 'react'
import {
  FastForward,
  HeartHandshake,
  MonitorSmartphone,
  TrendingUp,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type StatTone = 'blue' | 'green' | 'red' | 'amber' | 'purple'

const TONE: Record<
  StatTone,
  { card: string; icon: string }
> = {
  blue: {
    card: 'border-blue-200 bg-blue-50 dark:border-blue-400/30 dark:bg-blue-500/15',
    icon: 'text-blue-500',
  },
  green: {
    card: 'border-green-600/30 bg-green-50 dark:border-green-500/30 dark:bg-green-500/15',
    icon: 'text-green-600 dark:text-green-500',
  },
  red: {
    card: 'border-red-200 bg-red-50 dark:border-red-400/30 dark:bg-red-400/15',
    icon: 'text-red-500',
  },
  amber: {
    card: 'border-amber-600/30 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/15',
    icon: 'text-amber-600 dark:text-amber-500',
  },
  purple: {
    card: 'border-purple-200 bg-purple-50 dark:border-purple-400/30 dark:bg-purple-400/15',
    icon: 'text-purple-500',
  },
}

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

function useInViewOnce<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || inView) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true)
          io.disconnect()
        }
      },
      { threshold: 0.25 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [inView])

  return { ref, inView }
}

function AnimatedStat({
  value,
  suffix = '',
  prefix = '',
  decimals = 0,
  active,
  delayMs = 0,
}: {
  value: number
  suffix?: string
  prefix?: string
  decimals?: number
  active: boolean
  delayMs?: number
}) {
  const [go, setGo] = useState(false)
  useEffect(() => {
    if (!active) return
    const t = window.setTimeout(() => setGo(true), delayMs)
    return () => window.clearTimeout(t)
  }, [active, delayMs])

  const n = useCountUp(value, go)
  const shown =
    decimals > 0 ? n.toFixed(decimals) : Math.round(n).toLocaleString()

  return (
    <span className="font-medium tabular-nums tracking-tight text-5xl text-[color:var(--foreground,inherit)]">
      {prefix}
      {shown}
      {suffix}
    </span>
  )
}

/**
 * Landing impact grid — SalesNest business outcomes vs teams training without a system.
 * Layout adapted from 21st.dev `@shadcnui-blocks/components/stats-06`.
 */
export function Stats() {
  const { ref, inView } = useInViewOnce<HTMLDivElement>()

  return (
    <div ref={ref} className="mx-auto w-full max-w-5xl px-6 py-6 sm:py-10">
      <p className="text-center font-[family-name:var(--font-mono)] text-sn-xs font-medium uppercase tracking-[0.32em] text-[#4f8ef7]">
        The cost of waiting
      </p>
      <h2 className="mt-3 text-balance text-center font-medium text-4xl tracking-tight text-[color:var(--text,#0f172a)] md:text-4xl">
        What changes when practice stops living on live deals
      </h2>

      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
        <div className={cn('rounded-xl border p-6 py-7', TONE.blue.card)}>
          <MonitorSmartphone className={cn('mb-7 h-10 w-10 stroke-[1.75px]', TONE.blue.icon)} />
          <AnimatedStat value={58} suffix="%" active={inView} delayMs={0} />
          <p className="mt-4 text-foreground/80 text-xl">
            Faster time to process fluency
            <span className="mt-1 block text-sn-sm text-muted-foreground">
              New and experienced reps hit the same standard sooner
            </span>
          </p>
        </div>

        <div className={cn('rounded-xl border p-6 py-7', TONE.green.card)}>
          <FastForward className={cn('mb-7 h-10 w-10 stroke-[1.75px]', TONE.green.icon)} />
          <AnimatedStat value={4} suffix="×" active={inView} delayMs={80} />
          <p className="mt-4 text-foreground/80 text-xl">
            More coaching touchpoints
            <span className="mt-1 block text-sn-sm text-muted-foreground">
              Without hiring more managers to sit every call
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-4 sm:col-span-2 md:col-span-1 md:row-span-2">
          <div className={cn('rounded-xl border p-6 py-7', TONE.red.card)}>
            <HeartHandshake className={cn('mb-7 h-10 w-10 stroke-[1.75px]', TONE.red.icon)} />
            <AnimatedStat value={98} suffix="%" active={inView} delayMs={120} />
            <p className="mt-4 text-foreground/80 text-xl">
              Of skill drills happen before the live call
              <span className="mt-1 block text-sn-sm text-muted-foreground">
                Practice comes off the book of business
              </span>
            </p>
          </div>

          <div
            className={cn(
              'flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border p-5 pb-0',
              TONE.red.card,
            )}
          >
            <p className="text-sn-sm font-medium text-foreground/80">
              Ramp compression
              <span className="mt-0.5 block text-sn-xs text-muted-foreground">
                Days to process fluency with Hatch vs without SalesNest
              </span>
            </p>
            <RampCompressionIllustration className="mt-2 h-auto w-full flex-1" />
          </div>
        </div>

        <div className={cn('rounded-xl border p-6 py-7', TONE.amber.card)}>
          <TrendingUp className={cn('mb-7 h-10 w-10 stroke-[1.75px]', TONE.amber.icon)} />
          <AnimatedStat value={35} suffix="%" active={inView} delayMs={160} />
          <p className="mt-4 text-foreground/80 text-xl">
            Fewer forecast surprises
            <span className="mt-1 block text-sn-sm text-muted-foreground">
              Hidden skill gaps surface in practice, not the pipeline
            </span>
          </p>
        </div>

        <div className={cn('rounded-xl border p-6 py-7', TONE.purple.card)}>
          <Users className={cn('mb-7 h-10 w-10 stroke-[1.75px]', TONE.purple.icon)} />
          <AnimatedStat value={2.4} suffix="×" decimals={1} active={inView} delayMs={200} />
          <p className="mt-4 text-foreground/80 text-xl">
            Discovery readiness
            <span className="mt-1 block text-sn-sm text-muted-foreground">
              Before any rep, new or tenured, runs the hard conversation live
            </span>
          </p>
        </div>
      </div>
    </div>
  )
}

/** Compact visual: ramp days compress from status-quo to Hatch. */
function RampCompressionIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg" aria-hidden {...props}>
      <defs>
        <linearGradient id="sn-ramp-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF725E" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#FF725E" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      <rect x="24" y="28" width="312" height="148" rx="18" className="fill-red-400/10" />
      <text x="44" y="58" className="fill-red-500/70" style={{ fontSize: 11, fontFamily: 'ui-sans-serif, system-ui' }}>
        WITHOUT SALESNEST
      </text>
      <text x="44" y="88" className="fill-[#0f172a]" style={{ fontSize: 28, fontWeight: 600, fontFamily: 'ui-sans-serif, system-ui' }}>
        90 days
      </text>
      <rect x="44" y="104" width="200" height="10" rx="5" fill="url(#sn-ramp-fill)" />
      <path d="M44 140 H200" stroke="#FF725E" strokeWidth="2" strokeDasharray="4 4" opacity="0.5" />
      <text x="44" y="164" className="fill-red-500" style={{ fontSize: 11, fontFamily: 'ui-sans-serif, system-ui' }}>
        WITH HATCH: 38 DAYS
      </text>
      <rect x="44" y="172" width="84" height="10" rx="5" fill="#FF725E" opacity="0.85" />
      <circle cx="292" cy="96" r="36" className="fill-red-400/20" />
      <text
        x="292"
        y="102"
        textAnchor="middle"
        className="fill-red-500"
        style={{ fontSize: 18, fontWeight: 700, fontFamily: 'ui-sans-serif, system-ui' }}
      >
        58%
      </text>
    </svg>
  )
}

export default Stats
