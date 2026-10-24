'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  BookOpenCheck,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  LineChart,
  Mic2,
  ShieldCheck,
  Users,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { LandingSectionBackdrop } from '@/components/landing/LandingSectionBackdrop'
import { useDemoBooking } from '@/components/landing/DemoBookingProvider'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'
import { cn } from '@/lib/utils'

type StepTone = 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue'

type JourneyStep = {
  icon: LucideIcon
  title: string
  description: string
  tone: StepTone
  short: string
}

const AUTO_MS = 7000

/** Unified stage card surface — SalesNest blue (all steps). */
const JOURNEY_STAGE_PANEL =
  'bg-gradient-to-br from-[#eff6ff] via-[#f5f9ff] to-[#dbeafe]/70'

const JOURNEY_STAGE_MESH = 'from-[#4f8ef7]/30 via-[#6366f1]/16 to-[#93c5fd]/10'
const JOURNEY_STAGE_MESH_ACCENT = 'bg-[#4f8ef7]/20'

const STEPS: JourneyStep[] = [
  {
    icon: BrainCircuit,
    title: 'Capture your playbook',
    short: 'Capture',
    description: 'Products, buyers, talk tracks, and real conversations become your source of truth.',
    tone: 'sky',
  },
  {
    icon: BookOpenCheck,
    title: 'Build the training',
    short: 'Train',
    description: 'Hatch turns that knowledge into modules and drills for every tenure on the floor.',
    tone: 'emerald',
  },
  {
    icon: Mic2,
    title: 'Practice the hard calls',
    short: 'Practice',
    description: 'Reps rehearse discovery, objections, and close before revenue is on the line.',
    tone: 'amber',
  },
  {
    icon: ShieldCheck,
    title: 'See who is ready',
    short: 'Readiness',
    description: 'Managers get skill gaps, progress, and clear coaching priorities.',
    tone: 'rose',
  },
  {
    icon: Users,
    title: 'Coach the whole floor',
    short: 'Coach',
    description: 'One system for new hires, experienced sellers, and everyone in between.',
    tone: 'indigo',
  },
  {
    icon: LineChart,
    title: 'Prove what works',
    short: 'Prove',
    description: 'Readiness trends show up before forecast risk, not after the deal slips.',
    tone: 'blue',
  },
]

const TONE: Record<
  StepTone,
  {
    icon: string
    glow: string
    dock: string
    dockGlow: string
    mesh: string
    meshAccent: string
    iconTile: string
    ring: string
    label: string
    panel: string
  }
> = {
  sky: {
    icon: 'text-sky-600',
    glow: 'shadow-[0_12px_36px_-14px_rgba(79,142,247,0.45)]',
    dock: 'bg-sky-500',
    dockGlow: 'bg-sky-400/35',
    mesh: JOURNEY_STAGE_MESH,
    meshAccent: JOURNEY_STAGE_MESH_ACCENT,
    iconTile: 'bg-gradient-to-br from-sky-50 via-white to-[#eff6ff]',
    ring: 'ring-sky-300/45',
    label: 'text-sky-600',
    panel: JOURNEY_STAGE_PANEL,
  },
  emerald: {
    icon: 'text-emerald-600',
    glow: 'shadow-[0_12px_36px_-14px_rgba(16,185,129,0.4)]',
    dock: 'bg-emerald-500',
    dockGlow: 'bg-emerald-400/35',
    mesh: JOURNEY_STAGE_MESH,
    meshAccent: JOURNEY_STAGE_MESH_ACCENT,
    iconTile: 'bg-gradient-to-br from-emerald-50 via-white to-[#ecfdf5]',
    ring: 'ring-emerald-300/45',
    label: 'text-emerald-600',
    panel: JOURNEY_STAGE_PANEL,
  },
  amber: {
    icon: 'text-amber-600',
    glow: 'shadow-[0_12px_36px_-14px_rgba(245,158,11,0.38)]',
    dock: 'bg-amber-500',
    dockGlow: 'bg-amber-400/35',
    mesh: JOURNEY_STAGE_MESH,
    meshAccent: JOURNEY_STAGE_MESH_ACCENT,
    iconTile: 'bg-gradient-to-br from-amber-50 via-white to-[#fffbeb]',
    ring: 'ring-amber-300/45',
    label: 'text-amber-700',
    panel: JOURNEY_STAGE_PANEL,
  },
  rose: {
    icon: 'text-rose-600',
    glow: 'shadow-[0_12px_36px_-14px_rgba(244,63,94,0.35)]',
    dock: 'bg-rose-500',
    dockGlow: 'bg-rose-400/35',
    mesh: JOURNEY_STAGE_MESH,
    meshAccent: JOURNEY_STAGE_MESH_ACCENT,
    iconTile: 'bg-gradient-to-br from-rose-50 via-white to-[#fff1f2]',
    ring: 'ring-rose-300/45',
    label: 'text-rose-600',
    panel: JOURNEY_STAGE_PANEL,
  },
  indigo: {
    icon: 'text-indigo-600',
    glow: 'shadow-[0_12px_36px_-14px_rgba(99,102,241,0.42)]',
    dock: 'bg-indigo-500',
    dockGlow: 'bg-indigo-400/35',
    mesh: JOURNEY_STAGE_MESH,
    meshAccent: JOURNEY_STAGE_MESH_ACCENT,
    iconTile: 'bg-gradient-to-br from-indigo-50 via-white to-[#eef2ff]',
    ring: 'ring-indigo-300/45',
    label: 'text-indigo-600',
    panel: JOURNEY_STAGE_PANEL,
  },
  blue: {
    icon: 'text-[#2563eb]',
    glow: 'shadow-[0_12px_36px_-14px_rgba(79,142,247,0.5)]',
    dock: 'bg-[#4f8ef7]',
    dockGlow: 'bg-[#4f8ef7]/35',
    mesh: JOURNEY_STAGE_MESH,
    meshAccent: JOURNEY_STAGE_MESH_ACCENT,
    iconTile: 'bg-gradient-to-br from-[#dbeafe] via-white to-[#eef2ff]',
    ring: 'ring-[#93c5fd]/50',
    label: 'text-[#2563eb]',
    panel: JOURNEY_STAGE_PANEL,
  },
}

const EASE = [0.19, 1, 0.22, 1] as const

function StepRing({ index, total }: { index: number; total: number }) {
  const r = 18
  const c = 2 * Math.PI * r
  const progress = (index + 1) / total
  const offset = c * (1 - progress)

  return (
    <svg
      className="size-11 text-slate-200 drop-shadow-[0_0_6px_rgba(79,142,247,0.25)] sm:size-12"
      viewBox="0 0 44 44"
      aria-hidden
    >
      <circle cx="22" cy="22" r={r} fill="none" stroke="currentColor" strokeWidth="2.5" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        stroke="url(#journey-ring-grad)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 22 22)"
        className="transition-[stroke-dashoffset] duration-500 ease-out"
      />
      <defs>
        <linearGradient id="journey-ring-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#4f8ef7" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>
    </svg>
  )
}

/**
 * Landing section 3 — interactive process stage + dock (distinct from section 2 grid).
 */
export function Journey() {
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const scrollRoot = useLandingScrollRoot()
  const reduceMotion = useReducedMotion() ?? false
  const { openDemoBooking, isConfigured } = useDemoBooking()

  const [index, setIndex] = useState(0)
  const [progressKey, setProgressKey] = useState(0)
  const [sectionInView, setSectionInView] = useState(true)
  const step = STEPS[index]!
  const StepIcon = step.icon
  const tone = TONE[step.tone]

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    container: scrollRoot,
    offset: ['start end', 'start 0.25'],
  })
  const sectionLift = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [32, 0])
  const sectionOpacity = useTransform(scrollYProgress, [0, 0.5], reduceMotion ? [1, 1] : [0.65, 1])

  const pick = useCallback((i: number) => {
    setIndex(((i % STEPS.length) + STEPS.length) % STEPS.length)
    setProgressKey((k) => k + 1)
  }, [])

  const prev = useCallback(() => pick(index - 1), [pick, index])
  const next = useCallback(() => pick(index + 1), [pick, index])

  useEffect(() => {
    const root = scrollRoot.current
    const target = sectionRef.current
    if (!target) return
    const io = new IntersectionObserver(
      ([entry]) => {
        setSectionInView(entry?.isIntersecting ?? false)
      },
      { root: root ?? undefined, threshold: 0.35 },
    )
    io.observe(target)
    return () => io.disconnect()
  }, [scrollRoot])

  useEffect(() => {
    if (reduceMotion || !sectionInView) return
    const id = window.setTimeout(() => {
      setIndex((i) => (i + 1) % STEPS.length)
      setProgressKey((k) => k + 1)
    }, AUTO_MS)
    return () => window.clearTimeout(id)
  }, [index, reduceMotion, sectionInView])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prev()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      }
    }
    el.addEventListener('keydown', onKey)
    return () => el.removeEventListener('keydown', onKey)
  }, [prev, next])

  const cta = (
    <>
      Book a demo
      <ArrowUpRight className="ml-2 size-4" aria-hidden />
    </>
  )

  return (
    <section
      ref={sectionRef}
      id="journey"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-hidden"
      aria-label="How SalesNest works"
    >
      <LandingSectionBackdrop variant="flow" scrollProgress={reduceMotion ? undefined : scrollYProgress} />

      <motion.div
        style={{ y: sectionLift, opacity: sectionOpacity }}
        className="relative z-10 flex h-full min-h-0 w-full flex-col justify-center px-[clamp(16px,4vw,40px)] pb-[clamp(0.75rem,2vh,1.25rem)] pt-[calc(4rem+clamp(0.5rem,1.5vh,1rem))]"
      >
        <div className="mx-auto flex w-full max-w-5xl min-h-0 flex-1 flex-col gap-5 sm:gap-6">
          <header className="reveal text-center">
            <p
              className="inline-flex items-center rounded-full border border-[#4f8ef7]/20 bg-[#eff6ff]/90 px-3 py-1 font-mono text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-[#3b82f6] sm:text-[0.72rem]"
            >
              How we work
            </p>
            <h2
              className="reveal reveal-delay-1 mt-3 font-[family-name:var(--font-display)] text-[clamp(1.4rem,3vw,2.05rem)] font-bold leading-[1.08] tracking-tight text-slate-900 text-balance"
            >
              Your process, trained into{' '}
              <span className="bg-gradient-to-r from-[#4f8ef7] to-[#6366f1] bg-clip-text text-transparent">
                every seat
              </span>
            </h2>
            <p className="reveal reveal-delay-2 mx-auto mt-2 max-w-lg text-[0.88rem] leading-relaxed text-slate-600 sm:text-[0.92rem]">
              Six steps from playbook to proof. One system for the whole floor.
            </p>
          </header>

          <div
            ref={stageRef}
            tabIndex={0}
            className="reveal reveal-delay-2 relative flex min-h-[min(17rem,38vh)] flex-[1.2] flex-col outline-none sm:min-h-[min(20rem,44vh)]"
            aria-roledescription="carousel"
            aria-label={`Process step ${index + 1} of ${STEPS.length}: ${step.title}`}
          >
            <div className="journey-stage-ring journey-stage-ring--brand relative flex h-full min-h-0 flex-1 overflow-hidden rounded-[1.35rem] p-[1px] sm:rounded-[1.5rem]">
              <motion.div
                key={step.tone}
                initial={false}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, ease: EASE }}
                className={cn(
                  'relative flex h-full min-h-[min(17rem,38vh)] w-full flex-col overflow-hidden rounded-[1.32rem] shadow-[0_24px_56px_-30px_rgba(79,142,247,0.22),0_16px_40px_-24px_rgba(15,23,42,0.14)] ring-1 ring-[#4f8ef7]/15 sm:min-h-[min(20rem,44vh)] sm:rounded-[1.47rem]',
                  tone.panel,
                )}
              >
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[rgba(79,142,247,0.08)] via-transparent to-[rgba(99,102,241,0.06)]"
                  aria-hidden
                />
                <div className="journey-stage-inner-grid pointer-events-none absolute inset-0 opacity-50" aria-hidden />

                <motion.div
                  className={cn(
                    'journey-stage-mesh-drift pointer-events-none absolute -left-[20%] -top-[40%] h-[140%] w-[140%] bg-gradient-to-br opacity-100',
                    tone.mesh,
                  )}
                  aria-hidden
                  initial={false}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.55, ease: EASE }}
                  key={`mesh-${step.tone}`}
                />
                {reduceMotion ? (
                  <div
                    className={cn(
                      'pointer-events-none absolute -right-[15%] bottom-[-25%] h-[70%] w-[55%] rounded-full opacity-45 blur-3xl',
                      tone.meshAccent,
                    )}
                    aria-hidden
                  />
                ) : (
                  <motion.div
                    className={cn(
                      'pointer-events-none absolute -right-[15%] bottom-[-25%] h-[70%] w-[55%] rounded-full blur-3xl',
                      tone.meshAccent,
                    )}
                    aria-hidden
                    initial={false}
                    animate={{ opacity: [0.35, 0.55, 0.35], scale: [1, 1.06, 1] }}
                    transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                    key={`accent-${step.tone}`}
                  />
                )}
                <div
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_65%_at_50%_0%,rgba(255,255,255,0.5),transparent_68%)]"
                  aria-hidden
                />

                <div className="absolute right-3 top-3 z-20 sm:right-4 sm:top-4">
                  <div className="relative flex items-center justify-center">
                    <StepRing index={index} total={STEPS.length} />
                    <span className="absolute font-mono text-[0.6rem] font-bold tabular-nums text-slate-700">
                      {index + 1}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={prev}
                  className="absolute left-2 top-1/2 z-20 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#4f8ef7]/25 bg-white/90 text-[#2563eb] shadow-[0_4px_16px_-4px_rgba(79,142,247,0.4)] backdrop-blur-sm transition-all hover:scale-105 hover:border-[#4f8ef7]/40 hover:shadow-[0_8px_24px_-6px_rgba(79,142,247,0.45)] active:scale-95 sm:left-3"
                  aria-label="Previous step"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={next}
                  className="absolute right-2 top-1/2 z-20 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-[#4f8ef7]/25 bg-white/90 text-[#2563eb] shadow-[0_4px_16px_-4px_rgba(79,142,247,0.4)] backdrop-blur-sm transition-all hover:scale-105 hover:border-[#4f8ef7]/40 hover:shadow-[0_8px_24px_-6px_rgba(79,142,247,0.45)] active:scale-95 sm:right-3"
                  aria-label="Next step"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>

                <div className="relative grid min-h-0 flex-1 grid-cols-1 items-center gap-5 px-12 py-8 sm:grid-cols-[auto_1fr] sm:gap-10 sm:px-14 sm:py-10">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`icon-${index}`}
                      initial={reduceMotion ? false : { opacity: 0, scale: 0.86, rotate: -8 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={reduceMotion ? undefined : { opacity: 0, scale: 0.9, rotate: 8, filter: 'blur(4px)' }}
                      transition={{ duration: 0.42, ease: EASE }}
                      className="flex justify-center sm:justify-start"
                    >
                      <div
                        className={cn(
                          'flex size-[5rem] items-center justify-center rounded-2xl border border-white/80 ring-2 sm:size-[5.75rem]',
                          tone.iconTile,
                          tone.glow,
                          tone.ring,
                        )}
                      >
                        <StepIcon className={cn('size-9 sm:size-10', tone.icon)} strokeWidth={1.6} aria-hidden />
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  <div className="min-w-0 text-center sm:text-left">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={step.title}
                        initial={reduceMotion ? false : { opacity: 0, y: 16, filter: 'blur(6px)' }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                        exit={reduceMotion ? undefined : { opacity: 0, y: -12, filter: 'blur(4px)' }}
                        transition={{ duration: 0.4, ease: EASE }}
                      >
                        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                          <span className="font-mono text-[0.65rem] font-semibold tabular-nums tracking-[0.22em] text-slate-400">
                            Step {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="h-1 w-1 rounded-full bg-slate-300" aria-hidden />
                          <span
                            className={cn(
                              'text-[0.7rem] font-semibold uppercase tracking-[0.16em]',
                              tone.label,
                            )}
                          >
                            {step.short}
                          </span>
                        </div>
                        <h3
                          className="mt-2.5 font-[family-name:var(--font-display)] text-[clamp(1.2rem,2.6vw,1.7rem)] font-bold leading-tight tracking-tight text-slate-900"
                        >
                          {step.title}
                        </h3>
                        <p className="mt-3 max-w-xl text-[0.9rem] leading-relaxed text-slate-600 sm:text-[0.98rem]">
                          {step.description}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>

                {!reduceMotion ? (
                  <div className="absolute bottom-0 left-0 h-[3px] w-full overflow-hidden bg-slate-200/50" aria-hidden>
                    <div
                      key={`${index}-${progressKey}`}
                      className="journey-stage-progress h-full w-full origin-left bg-gradient-to-r from-[#4f8ef7] via-[#6366f1] to-emerald-400"
                    />
                  </div>
                ) : null}
              </motion.div>
            </div>
          </div>

          <nav className="reveal reveal-delay-3 shrink-0" aria-label="Process steps">
            <div
              className="flex gap-3 overflow-x-auto px-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:justify-between sm:gap-2"
              role="tablist"
            >
              {STEPS.map((s, i) => {
                const active = i === index
                const Icon = s.icon
                const t = TONE[s.tone]
                return (
                  <button
                    key={s.title}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`${s.title}, step ${i + 1}`}
                    onClick={() => pick(i)}
                    className={cn(
                      'relative flex min-w-[3.5rem] flex-1 flex-col items-center gap-1.5 px-1 py-1.5 transition-colors sm:min-w-0',
                      active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600',
                    )}
                  >
                    <span className="relative flex size-8 items-center justify-center sm:size-9">
                      {active ? (
                        <motion.span
                          layoutId="journey-dock-glow"
                          className={cn('absolute inset-0 rounded-full blur-md', t.dockGlow)}
                          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                        />
                      ) : null}
                      <Icon
                        className={cn('relative z-[1] size-[1.125rem] sm:size-5', active ? t.icon : 'text-current')}
                        strokeWidth={active ? 2.25 : 1.75}
                        aria-hidden
                      />
                    </span>
                    <span
                      className={cn(
                        'text-[0.65rem] font-medium sm:text-[0.68rem]',
                        active && cn('font-semibold', t.label),
                      )}
                    >
                      {s.short}
                    </span>
                    {active ? (
                      <motion.span
                        layoutId="journey-dock-marker"
                        className={cn('absolute -bottom-0.5 h-1 w-7 rounded-full', t.dock)}
                        transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                      />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </nav>

          <div className="reveal reveal-delay-4 flex justify-center pt-0.5">
            {isConfigured ? (
              <Button
                type="button"
                variant="gradient"
                size="lg"
                className="h-11 min-w-[11.5rem] rounded-xl border-0 bg-gradient-to-r from-[#4f8ef7] via-[#5b7cfa] to-[#6366f1] px-6 text-[0.95rem] font-semibold text-white shadow-[0_16px_40px_-14px_rgba(79,142,247,0.75)] transition-[transform,box-shadow] hover:scale-[1.04] hover:from-[#4580e8] hover:to-[#5558e8] hover:shadow-[0_20px_48px_-12px_rgba(79,142,247,0.85)]"
                onClick={openDemoBooking}
              >
                {cta}
              </Button>
            ) : (
              <Button
                asChild
                variant="gradient"
                size="lg"
                className="h-11 min-w-[11.5rem] rounded-xl border-0 bg-gradient-to-r from-[#4f8ef7] via-[#5b7cfa] to-[#6366f1] px-6 text-[0.95rem] font-semibold text-white shadow-[0_16px_40px_-14px_rgba(79,142,247,0.75)] transition-[transform,box-shadow] hover:scale-[1.04] hover:from-[#4580e8] hover:to-[#5558e8] hover:shadow-[0_20px_48px_-12px_rgba(79,142,247,0.85)]"
              >
                <Link href="/lp/request-demo">{cta}</Link>
              </Button>
            )}
          </div>
        </div>
      </motion.div>

      <style>{`
        .journey-stage-progress {
          animation: sn-journey-progress ${AUTO_MS}ms linear forwards;
          transform: scaleX(0);
        }
      `}</style>
    </section>
  )
}
