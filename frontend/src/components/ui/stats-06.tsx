'use client'

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type SVGProps,
} from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  FastForward,
  HeartHandshake,
  MonitorSmartphone,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'
import { cn } from '@/lib/utils'

type StatTone = 'blue' | 'green' | 'red' | 'amber' | 'purple'

const EASE = [0.19, 1, 0.22, 1] as const

const CARD_BASE =
  'impact-stat-card group relative z-0 overflow-hidden rounded-2xl border border-slate-200/55 bg-white/95 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-14px_rgba(15,23,42,0.12)] backdrop-blur-[2px] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.19,1,0.22,1)] hover:z-10 hover:-translate-y-1.5 hover:scale-[1.02] hover:border-[#4f8ef7]/25 hover:shadow-[0_24px_56px_-18px_rgba(15,23,42,0.2),0_12px_28px_-12px_rgba(79,142,247,0.18)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100'

const TONE: Record<
  StatTone,
  {
    card: string
    icon: string
    metric: string
    metricGradient: string
    mesh: string
    iconTile: string
    glow: string
  }
> = {
  blue: {
    card: CARD_BASE,
    icon: 'text-[#4f8ef7]',
    metric: 'text-[#1d4ed8]',
    metricGradient: 'from-[#1e40af] via-[#2563eb] to-[#6366f1]',
    mesh: 'from-[#4f8ef7]/16 via-[#6366f1]/8 to-transparent',
    iconTile:
      'bg-gradient-to-br from-[#eff6ff] to-[#dbeafe]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-[#4f8ef7]/18',
    glow: 'bg-[#4f8ef7]/28',
  },
  green: {
    card: CARD_BASE,
    icon: 'text-emerald-600',
    metric: 'text-emerald-700',
    metricGradient: 'from-emerald-800 via-emerald-600 to-[#4f8ef7]',
    mesh: 'from-emerald-400/14 via-[#4f8ef7]/6 to-transparent',
    iconTile:
      'bg-gradient-to-br from-emerald-50 to-emerald-100/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-emerald-200/80',
    glow: 'bg-emerald-400/24',
  },
  red: {
    card: CARD_BASE,
    icon: 'text-rose-500',
    metric: 'text-rose-600',
    metricGradient: 'from-rose-700 via-rose-500 to-[#6366f1]',
    mesh: 'from-rose-400/14 via-[#4f8ef7]/5 to-transparent',
    iconTile:
      'bg-gradient-to-br from-rose-50 to-rose-100/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-rose-200/75',
    glow: 'bg-rose-400/22',
  },
  amber: {
    card: CARD_BASE,
    icon: 'text-amber-600',
    metric: 'text-amber-700',
    metricGradient: 'from-amber-800 via-amber-600 to-orange-500',
    mesh: 'from-amber-400/14 via-transparent to-transparent',
    iconTile:
      'bg-gradient-to-br from-amber-50 to-amber-100/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-amber-200/80',
    glow: 'bg-amber-400/22',
  },
  purple: {
    card: CARD_BASE,
    icon: 'text-violet-600',
    metric: 'text-violet-700',
    metricGradient: 'from-violet-800 via-violet-600 to-[#4f8ef7]',
    mesh: 'from-violet-400/14 via-[#6366f1]/8 to-transparent',
    iconTile:
      'bg-gradient-to-br from-violet-50 to-violet-100/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] ring-1 ring-violet-200/80',
    glow: 'bg-violet-400/22',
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

function useInViewOnce<T extends HTMLElement>(
  scrollRootRef?: RefObject<HTMLElement | null>,
) {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || inView) return

    const root =
      scrollRootRef?.current ??
      document.querySelector<HTMLElement>('.cosmos-landing-root')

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
  prefix = '',
  decimals = 0,
  active,
  delayMs = 0,
  gradientClass,
}: {
  value: number
  suffix?: string
  prefix?: string
  decimals?: number
  active: boolean
  delayMs?: number
  gradientClass: string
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
        'impact-stat-metric-glow block bg-gradient-to-br bg-clip-text font-[family-name:var(--font-display)] text-[clamp(2.35rem,4.8vw,2.85rem)] font-bold tabular-nums leading-none tracking-tight text-transparent',
        gradientClass,
      )}
    >
      {prefix}
      {shown}
      {suffix}
    </span>
  )
}

type StatCardProps = {
  tone: StatTone
  icon: LucideIcon
  delay: number
  inView: boolean
  reduceMotion: boolean
  className?: string
  showIcon?: boolean
  children: ReactNode
}

function StatCard({
  tone,
  icon: Icon,
  delay,
  inView,
  reduceMotion,
  className,
  showIcon = true,
  children,
}: StatCardProps) {
  const t = TONE[tone]
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 22, scale: 0.98 }}
      animate={inView ? { opacity: 1, y: 0, scale: 1 } : undefined}
      transition={{ duration: 0.6, delay, ease: EASE }}
      className={cn(t.card, 'p-5 sm:p-6', className)}
    >
      <div className="impact-stat-card__shine" aria-hidden />
      <div className="impact-stat-card__grid pointer-events-none absolute inset-0 opacity-70" aria-hidden />
      <div
        className={cn(
          'pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full opacity-40 blur-3xl transition-opacity duration-500 group-hover:opacity-100',
          t.glow,
        )}
        aria-hidden
      />
      <div
        className={cn(
          'journey-stage-mesh-drift pointer-events-none absolute -left-[20%] bottom-[-30%] h-[55%] w-[70%] rounded-full bg-gradient-to-tr opacity-40 blur-2xl transition-opacity duration-500 group-hover:opacity-70',
          t.mesh,
        )}
        aria-hidden
      />
      <div
        className={cn(
          'pointer-events-none absolute inset-0 bg-gradient-to-br opacity-[0.5] transition-opacity duration-500 group-hover:opacity-[0.72]',
          t.mesh,
        )}
        aria-hidden
      />
      <div className="relative z-[1] flex flex-col gap-5">
        {showIcon ? (
          <div
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-110 motion-reduce:group-hover:scale-100',
              t.iconTile,
            )}
          >
            <Icon className={cn('size-5 stroke-[1.85px]', t.icon)} aria-hidden />
          </div>
        ) : null}
        <div className="min-w-0">{children}</div>
      </div>
    </motion.div>
  )
}

function FeaturedImpactColumn({
  inView,
  reduceMotion,
}: {
  inView: boolean
  reduceMotion: boolean
}) {
  const t = TONE.red
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 26, scale: 0.98 }}
      animate={inView ? { opacity: 1, y: 0, scale: 1 } : undefined}
      transition={{ duration: 0.65, delay: 0.08, ease: EASE }}
      className="flex min-h-0 flex-col sm:col-span-2 md:col-span-1 md:row-span-2"
    >
      <div
        className="journey-stage-ring journey-stage-ring--brand relative flex h-full min-h-[min(17.5rem,38vh)] flex-1 overflow-hidden rounded-[1.35rem] p-[1px] sm:min-h-[min(20rem,42vh)] sm:rounded-[1.45rem]"
      >
        <div
          className={cn(
            'impact-stat-featured-panel relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-[1.32rem] bg-gradient-to-br from-[#eff6ff] via-[#f8fafc] to-[#dbeafe]/75 sm:rounded-[1.42rem]',
          )}
        >
          <div className="journey-stage-inner-grid pointer-events-none absolute inset-0 opacity-80" aria-hidden />
          <div
            className="journey-stage-mesh-drift pointer-events-none absolute -right-[25%] -top-[20%] h-[min(55%,220px)] w-[min(80%,320px)] rounded-full bg-gradient-to-br from-[#4f8ef7]/28 via-[#6366f1]/12 to-transparent blur-3xl"
            aria-hidden
          />

          <div className="relative z-[1] flex min-h-0 flex-1 flex-col p-5 sm:p-6">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#4f8ef7]/20 bg-white/70 px-2.5 py-1 text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-[#3b82f6] backdrop-blur-sm">
              <span className="size-1.5 rounded-full bg-[#4f8ef7] shadow-[0_0_8px_rgba(79,142,247,0.8)]" />
              Flagship outcome
            </div>

            <div className="mt-4 flex items-start gap-5 sm:gap-6">
              <div className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-xl', t.iconTile)}>
                <HeartHandshake className={cn('size-[1.15rem] stroke-[1.85px]', t.icon)} aria-hidden />
              </div>
              <div className="min-w-0">
                <AnimatedStat
                  value={98}
                  suffix="%"
                  active={inView}
                  delayMs={100}
                  gradientClass={t.metricGradient}
                />
                <p className="mt-2 text-[0.92rem] font-medium leading-snug text-slate-900 sm:text-[0.95rem]">
                  Of skill drills happen before the live call
                  <span className="mt-1 block text-sn-sm font-normal text-slate-500">
                    Practice comes off the book of business
                  </span>
                </p>
              </div>
            </div>

            <div
              className="my-4 h-px shrink-0 bg-gradient-to-r from-transparent via-[#4f8ef7]/30 to-transparent sm:my-5"
              aria-hidden
            />

            <div className="flex min-h-0 flex-1 flex-col">
              <p className="text-sn-sm font-medium text-slate-900">
                Ramp compression
                <span className="mt-0.5 block text-sn-xs font-normal text-slate-500">
                  Days to process fluency with Hatch vs without SalesNest
                </span>
              </p>
              <RampCompressionIllustration active={inView} className="mt-2 h-auto w-full flex-1" />
            </div>
          </div>
        </div>
      </div>
    </motion.div>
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
    <div ref={ref} className="mx-auto flex w-full max-w-6xl min-h-0 flex-col">
      <header className="shrink-0 text-center">
        <p
          className="reveal inline-flex items-center rounded-full border border-[#4f8ef7]/20 bg-[#eff6ff]/90 px-3 py-1 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-[#3b82f6] sm:text-[0.7rem]"
        >
          The cost of waiting
        </p>
        <h2
          id="impact-heading"
          className="reveal reveal-delay-1 mt-2.5 font-[family-name:var(--font-display)] text-[clamp(1.35rem,2.8vw,2rem)] font-bold leading-[1.1] tracking-tight text-slate-900 text-balance"
        >
          What changes when practice stops living on{' '}
          <span className="bg-gradient-to-r from-[#4f8ef7] to-[#6366f1] bg-clip-text text-transparent">
            live deals
          </span>
        </h2>
        <p className="reveal reveal-delay-2 mx-auto mt-2 max-w-md text-[0.82rem] leading-relaxed text-slate-500 sm:text-[0.88rem]">
          Outcomes teams see when drills move ahead of pipeline — not after the quarter slips.
        </p>
      </header>

      <div className="reveal reveal-delay-3 mt-5 grid min-h-0 flex-1 grid-cols-1 gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-3.5 md:grid-cols-3 md:gap-3">
        <StatCard tone="blue" icon={MonitorSmartphone} delay={0} inView={inView} reduceMotion={reduceMotion}>
          <AnimatedStat value={58} suffix="%" active={inView} gradientClass={TONE.blue.metricGradient} />
          <p className="mt-3 text-[0.95rem] font-medium leading-snug text-slate-900 sm:text-base">
            Faster time to process fluency
            <span className="mt-1 block text-sn-sm font-normal text-slate-500">
              New and experienced reps hit the same standard sooner
            </span>
          </p>
        </StatCard>

        <StatCard tone="green" icon={FastForward} delay={0.06} inView={inView} reduceMotion={reduceMotion}>
          <AnimatedStat
            value={4}
            suffix="×"
            active={inView}
            delayMs={80}
            gradientClass={TONE.green.metricGradient}
          />
          <p className="mt-3 text-[0.95rem] font-medium leading-snug text-slate-900 sm:text-base">
            More coaching touchpoints
            <span className="mt-1 block text-sn-sm font-normal text-slate-500">
              Without hiring more managers to sit every call
            </span>
          </p>
        </StatCard>

        <FeaturedImpactColumn inView={inView} reduceMotion={reduceMotion} />

        <StatCard tone="amber" icon={TrendingUp} delay={0.12} inView={inView} reduceMotion={reduceMotion}>
          <AnimatedStat
            value={35}
            suffix="%"
            active={inView}
            delayMs={160}
            gradientClass={TONE.amber.metricGradient}
          />
          <p className="mt-3 text-[0.95rem] font-medium leading-snug text-slate-900 sm:text-base">
            Fewer forecast surprises
            <span className="mt-1 block text-sn-sm font-normal text-slate-500">
              Hidden skill gaps surface in practice, not the pipeline
            </span>
          </p>
        </StatCard>

        <StatCard tone="purple" icon={Users} delay={0.16} inView={inView} reduceMotion={reduceMotion}>
          <AnimatedStat
            value={2.4}
            suffix="×"
            decimals={1}
            active={inView}
            delayMs={200}
            gradientClass={TONE.purple.metricGradient}
          />
          <p className="mt-3 text-[0.95rem] font-medium leading-snug text-slate-900 sm:text-base">
            Discovery readiness
            <span className="mt-1 block text-sn-sm font-normal text-slate-500">
              Before any rep, new or tenured, runs the hard conversation live
            </span>
          </p>
        </StatCard>
      </div>
    </div>
  )
}

/** Ramp days compress from status-quo to Hatch — animates when section enters view. */
function RampCompressionIllustration({
  active,
  ...props
}: SVGProps<SVGSVGElement> & { active?: boolean }) {
  const reduceMotion = useReducedMotion() ?? false
  const go = active && !reduceMotion
  const uid = useId().replace(/:/g, '')
  const fillId = `sn-ramp-fill-${uid}`
  const hatchId = `sn-ramp-hatch-${uid}`
  const panelId = `sn-ramp-panel-${uid}`

  return (
    <svg viewBox="0 0 360 200" xmlns="http://www.w3.org/2000/svg" aria-hidden {...props}>
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#94a3b8" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id={hatchId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#4f8ef7" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
        <linearGradient id={panelId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#f1f5f9" stopOpacity="0.85" />
        </linearGradient>
      </defs>
      <rect x="20" y="22" width="320" height="156" rx="20" fill={`url(#${panelId})`} />
      <rect x="20" y="22" width="320" height="156" rx="20" fill="none" stroke="rgba(79,142,247,0.12)" strokeWidth="1" />
      <text
        x="40"
        y="52"
        className="fill-slate-400"
        style={{ fontSize: 9.5, fontFamily: 'ui-monospace, monospace', letterSpacing: '0.14em' }}
      >
        WITHOUT SALESNEST
      </text>
      <motion.text
        x="40"
        y="84"
        className="fill-slate-800"
        style={{ fontSize: 24, fontWeight: 700, fontFamily: 'ui-sans-serif, system-ui' }}
        initial={{ opacity: 0.4 }}
        animate={{ opacity: go || (reduceMotion && active) ? 1 : 0.4 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        90 days
      </motion.text>
      <motion.rect
        x="40"
        y="98"
        height="11"
        rx="5.5"
        fill={`url(#${fillId})`}
        initial={{ width: 0 }}
        animate={{ width: go ? 196 : reduceMotion && active ? 196 : 0 }}
        transition={{ duration: 1.05, delay: 0.2, ease: EASE }}
      />
      <motion.path
        d="M40 132 H236"
        stroke="#cbd5e1"
        strokeWidth="1.5"
        strokeDasharray="5 5"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{
          pathLength: go ? 1 : reduceMotion && active ? 1 : 0,
          opacity: go || (reduceMotion && active) ? 0.75 : 0,
        }}
        transition={{ duration: 0.75, delay: 0.4, ease: EASE }}
      />
      <text
        x="40"
        y="156"
        className="fill-[#4f8ef7]"
        style={{ fontSize: 9.5, fontFamily: 'ui-monospace, monospace', letterSpacing: '0.1em' }}
      >
        WITH HATCH · 38 DAYS
      </text>
      <motion.rect
        x="40"
        y="164"
        height="11"
        rx="5.5"
        fill={`url(#${hatchId})`}
        initial={{ width: 0 }}
        animate={{ width: go ? 82 : reduceMotion && active ? 82 : 0 }}
        transition={{ duration: 0.9, delay: 0.55, ease: EASE }}
      />
      <motion.g
        initial={{ scale: 0.75, opacity: 0 }}
        animate={{
          scale: go || (reduceMotion && active) ? 1 : 0.75,
          opacity: go || (reduceMotion && active) ? 1 : 0,
        }}
        transition={{ duration: 0.55, delay: 0.72, ease: EASE }}
        style={{ transformOrigin: '288px 92px' }}
      >
        <circle cx="288" cy="92" r="38" fill="#eff6ff" />
        <circle cx="288" cy="92" r="36" fill="none" stroke="#4f8ef7" strokeWidth="2" strokeOpacity="0.35" />
        <circle cx="288" cy="92" r="30" fill="none" stroke="#6366f1" strokeWidth="1" strokeOpacity="0.2" />
        <text
          x="288"
          y="98"
          textAnchor="middle"
          className="fill-[#1d4ed8]"
          style={{ fontSize: 16, fontWeight: 700, fontFamily: 'ui-sans-serif, system-ui' }}
        >
          −58%
        </text>
      </motion.g>
    </svg>
  )
}

export default Stats
