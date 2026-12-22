'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import {
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Headphones,
  LineChart,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { LandingSectionBackdrop } from '@/components/landing/LandingSectionBackdrop'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import {
  JourneyStepMetaphor,
  type JourneyMetaphorId,
} from '@/components/sections/JourneyStepMetaphors'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'
import {
  LANDING_STORY_EVENT,
  type LandingStoryEventDetail,
} from '@/hooks/useLandingSectionSnap'
import { cn } from '@/lib/utils'

type CapabilityHue = 'sky' | 'violet' | 'cyan' | 'mint' | 'rose' | 'amber'

/** Soft colorful chips — distinct per capability, never gray-on-gray. */
const HUE: Record<
  CapabilityHue,
  { wash: string; chip: string; ink: string; accent: string; rail: string; glow: string }
> = {
  sky: {
    wash: 'bg-[#e8f1ff]',
    chip: 'bg-[#d9e8ff] text-[#2f6fe0]',
    ink: 'text-[#2f6fe0]',
    accent: '#2f6fe0',
    rail: 'bg-[#2f6fe0]',
    glow: 'shadow-[0_12px_28px_-16px_rgba(47,111,224,0.4)]',
  },
  violet: {
    wash: 'bg-[#eee8ff]',
    chip: 'bg-[#e2daff] text-[#6b5ce7]',
    ink: 'text-[#6b5ce7]',
    accent: '#6b5ce7',
    rail: 'bg-[#6b5ce7]',
    glow: 'shadow-[0_12px_28px_-16px_rgba(107,92,231,0.38)]',
  },
  cyan: {
    wash: 'bg-[#e3f6fb]',
    chip: 'bg-[#d0eff7] text-[#0b8eab]',
    ink: 'text-[#0b8eab]',
    accent: '#0b8eab',
    rail: 'bg-[#0b8eab]',
    glow: 'shadow-[0_12px_28px_-16px_rgba(11,142,171,0.36)]',
  },
  mint: {
    wash: 'bg-[#e4f6ef]',
    chip: 'bg-[#d0efe3] text-[#0f8a6a]',
    ink: 'text-[#0f8a6a]',
    accent: '#0f8a6a',
    rail: 'bg-[#0f8a6a]',
    glow: 'shadow-[0_12px_28px_-16px_rgba(15,138,106,0.36)]',
  },
  rose: {
    wash: 'bg-[#fce8ef]',
    chip: 'bg-[#f8d5e0] text-[#c23b5e]',
    ink: 'text-[#c23b5e]',
    accent: '#c23b5e',
    rail: 'bg-[#c23b5e]',
    glow: 'shadow-[0_12px_28px_-16px_rgba(194,59,94,0.34)]',
  },
  amber: {
    wash: 'bg-[#fff3e0]',
    chip: 'bg-[#ffe4bd] text-[#c47a12]',
    ink: 'text-[#c47a12]',
    accent: '#c47a12',
    rail: 'bg-[#c47a12]',
    glow: 'shadow-[0_12px_28px_-16px_rgba(196,122,18,0.34)]',
  },
}

type JourneyStep = {
  word: string
  title: string
  caption: string
  metaphor: JourneyMetaphorId
  icon: LucideIcon
  hue: CapabilityHue
}

const STEPS: JourneyStep[] = [
  {
    word: 'Capture',
    title: 'One living source of truth',
    caption: 'No more digging through decks, threads, and tribal memory. Your playbook, captured once and kept current.',
    metaphor: 'capture',
    icon: BookOpen,
    hue: 'sky',
  },
  {
    word: 'Train',
    title: 'Training built from your playbook',
    caption: 'Skip the shadow and hope onboarding. SalesNest turns your playbook into modules and drills automatically.',
    metaphor: 'train',
    icon: GraduationCap,
    hue: 'violet',
  },
  {
    word: 'Practice',
    title: 'Rehearse before it counts',
    caption: 'The first hard objection used to land on a real buyer. Now reps rehearse it first.',
    metaphor: 'practice',
    icon: Headphones,
    hue: 'cyan',
  },
  {
    word: 'Readiness',
    title: 'See who is ready, and why',
    caption: 'Readiness used to be a guess. Now managers know exactly where every rep stands.',
    metaphor: 'readiness',
    icon: Target,
    hue: 'mint',
  },
  {
    word: 'Coach',
    title: 'Coach the whole floor',
    caption: 'Attention used to go to whoever was loudest. Now it’s one system for every tenure.',
    metaphor: 'coach',
    icon: Users,
    hue: 'rose',
  },
  {
    word: 'Prove',
    title: 'Prove what works',
    caption: 'Problems used to show up after the quarter closed. Now the signal shows up before the forecast risk.',
    metaphor: 'prove',
    icon: LineChart,
    hue: 'amber',
  },
]

const EASE = [0.22, 1, 0.36, 1] as const
const SPRING = { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.85 }
const AUTO_MS = 4500

/**
 * Landing section 3 — horizontal capability strip + expand panel (no screenshots).
 */
export function Journey({ scrollRootRef }: { scrollRootRef?: RefObject<HTMLElement | null> }) {
  const sectionRef = useRef<HTMLElement>(null)
  const storyRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const scrollRootFallback = useLandingScrollRoot()
  const scrollRoot = scrollRootRef ?? scrollRootFallback
  const reduceMotion = useReducedMotion() ?? false

  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(0)
  const [inView, setInView] = useState(false)
  const [paused, setPaused] = useState(false)
  const [autoplayEpoch, setAutoplayEpoch] = useState(0)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const wasInViewRef = useRef(false)
  const indexRef = useRef(0)
  const step = STEPS[index]!
  const palette = HUE[step.hue]
  indexRef.current = index

  const syncChevrons = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    const node = sectionRef.current
    if (!node) return
    const root = scrollRoot.current ?? document.querySelector<HTMLElement>('.cosmos-landing-root')
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        setInView(entry.isIntersecting && entry.intersectionRatio >= 0.2)
      },
      { root, threshold: [0, 0.2, 0.45, 0.65] },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [scrollRoot, scrollRootRef])

  useEffect(() => {
    if (inView && !wasInViewRef.current) {
      setIndex(0)
      setDirection(0)
      setAutoplayEpoch((e) => e + 1)
      setPaused(false)
    }
    wasInViewRef.current = inView
  }, [inView])

  useEffect(() => {
    if (!inView || reduceMotion || paused) return
    const id = window.setInterval(() => {
      setDirection(1)
      setIndex((i) => (i + 1) % STEPS.length)
      setAutoplayEpoch((e) => e + 1)
    }, AUTO_MS)
    return () => window.clearInterval(id)
  }, [inView, reduceMotion, paused, autoplayEpoch])

  useEffect(() => {
    syncChevrons()
    const el = scrollerRef.current
    if (!el) return
    const onResize = () => syncChevrons()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [syncChevrons])

  // Keep the active tile visible in the horizontal strip without scrolling the landing root.
  useEffect(() => {
    const scroller = scrollerRef.current
    const tile = scroller?.querySelector<HTMLElement>(`[data-capability-index="${index}"]`)
    if (!scroller || !tile) return
    const sLeft = scroller.scrollLeft
    const sRight = sLeft + scroller.clientWidth
    const tLeft = tile.offsetLeft
    const tRight = tLeft + tile.offsetWidth
    if (tLeft < sLeft) {
      scroller.scrollTo({ left: Math.max(0, tLeft - 12), behavior: reduceMotion ? 'auto' : 'smooth' })
    } else if (tRight > sRight) {
      scroller.scrollTo({
        left: tRight - scroller.clientWidth + 12,
        behavior: reduceMotion ? 'auto' : 'smooth',
      })
    }
  }, [index, reduceMotion])

  const selectStep = (i: number, fromUser = false) => {
    const current = indexRef.current
    const next = ((i % STEPS.length) + STEPS.length) % STEPS.length
    setDirection(next > current || (current === STEPS.length - 1 && next === 0) ? 1 : -1)
    setIndex(next)
    setAutoplayEpoch((e) => e + 1)
    if (fromUser) setPaused(true)
  }

  useEffect(() => {
    const node = storyRef.current
    if (!node) return
    const onStory = (event: Event) => {
      const detail = (event as CustomEvent<LandingStoryEventDetail>).detail
      const dir = detail?.direction
      if (dir !== 1 && dir !== -1) return
      const current = indexRef.current
      if (dir === 1 && current < STEPS.length - 1) {
        event.preventDefault()
        selectStep(current + 1, true)
      } else if (dir === -1 && current > 0) {
        event.preventDefault()
        selectStep(current - 1, true)
      }
    }
    node.addEventListener(LANDING_STORY_EVENT, onStory)
    return () => node.removeEventListener(LANDING_STORY_EVENT, onStory)
  }, [])

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    container: scrollRoot,
    offset: ['start end', 'start 0.25'],
  })
  const sectionLift = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [28, 0])
  const sectionOpacity = useTransform(scrollYProgress, [0, 0.5], reduceMotion ? [1, 1] : [0.7, 1])

  const scrollStrip = (dir: -1 | 1) => {
    scrollerRef.current?.scrollBy({
      left: dir * Math.min(280, (scrollerRef.current.clientWidth || 280) * 0.7),
      behavior: reduceMotion ? 'auto' : 'smooth',
    })
  }

  return (
    <section
      ref={sectionRef}
      id="journey"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-hidden"
      aria-label="How SalesNest works differently"
    >
      <LandingSectionBackdrop variant="flow" scrollProgress={reduceMotion ? undefined : scrollYProgress} />

      <motion.div
        style={{ y: sectionLift, opacity: sectionOpacity }}
        className="relative z-10 flex h-full min-h-0 w-full flex-col justify-center overflow-hidden px-[clamp(16px,4vw,40px)] pb-[clamp(0.75rem,2vh,1.5rem)] pt-[calc(3.75rem+clamp(0.35rem,1.2vh,0.75rem))]"
      >
        <div
          ref={storyRef}
          data-landing-story
          className="mx-auto flex w-full max-w-6xl min-h-0 flex-col gap-[clamp(0.85rem,2.2vh,1.5rem)]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false)
          }}
        >
          <header className="reveal shrink-0 text-center">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-[color:var(--blue)] sm:text-[0.7rem]">
              How we work differently
            </p>
            <h2 className="reveal reveal-delay-1 mt-[clamp(0.4rem,1.3vh,0.85rem)] font-[family-name:var(--font-display)] text-[clamp(1.45rem,min(3.4vw,4.8vh),2.75rem)] font-bold leading-[1.06] tracking-tight text-[color:var(--t1)] text-balance">
              Same floor. <span className="text-[color:var(--blue)]">A different way to ramp.</span>
            </h2>
          </header>

          {/* Capability strip */}
          <div className="reveal reveal-delay-2 relative min-h-0 shrink-0">
            {canScrollLeft ? (
              <button
                type="button"
                aria-label="Scroll capabilities left"
                onClick={() => scrollStrip(-1)}
                className="absolute -left-1 top-1/2 z-10 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] shadow-sm transition-colors hover:bg-[color:var(--s3)]/50 hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 sm:flex"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
            ) : null}
            {canScrollRight ? (
              <button
                type="button"
                aria-label="Scroll capabilities right"
                onClick={() => scrollStrip(1)}
                className="absolute -right-1 top-1/2 z-10 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t2)] shadow-sm transition-colors hover:bg-[color:var(--s3)]/50 hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 sm:flex"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            ) : null}

            <div
              ref={scrollerRef}
              role="tablist"
              aria-label="SalesNest capabilities"
              onScroll={syncChevrons}
              className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-6 lg:gap-3 lg:overflow-visible lg:pb-0"
            >
              {STEPS.map((s, i) => {
                const active = i === index
                const Icon = s.icon
                const hue = HUE[s.hue]
                return (
                  <motion.button
                    key={s.word}
                    type="button"
                    role="tab"
                    data-capability-index={i}
                    aria-selected={active}
                    aria-controls="journey-capability-panel"
                    id={`journey-capability-${s.word}`}
                    onClick={() => selectStep(i, true)}
                    initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { ...SPRING, delay: inView ? i * 0.045 : 0 }
                    }
                    whileHover={reduceMotion ? undefined : { y: -2 }}
                    className={cn(
                      'relative flex w-[148px] shrink-0 snap-start flex-col items-start gap-2.5 overflow-hidden rounded-[16px] border px-3.5 py-3.5 text-left transition-[border-color,box-shadow,background-color] duration-200 sm:w-[160px] lg:w-auto lg:min-w-0',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                      active
                        ? cn('border-transparent', hue.wash, hue.glow)
                        : 'border-[color:var(--line2)] bg-[color:var(--s1)] hover:border-transparent hover:bg-[color:var(--s2)]',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-9 items-center justify-center rounded-[11px] shadow-sm transition-colors',
                        hue.chip,
                      )}
                    >
                      <Icon className="size-4" strokeWidth={2.1} aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className={cn('block text-[0.7rem] font-semibold tabular-nums', hue.ink)}>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={cn(
                          'mt-0.5 block truncate text-[0.88rem] font-semibold',
                          active ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
                        )}
                      >
                        {s.word}
                      </span>
                    </span>
                    {active && inView && !reduceMotion ? (
                      <span className="absolute inset-x-3 bottom-2 h-0.5 overflow-hidden rounded-full bg-black/5">
                        <span
                          key={`cap-${index}-${autoplayEpoch}`}
                          className={cn('journey-progress-fill block h-full w-full rounded-full', hue.rail)}
                          style={{
                            animationDuration: `${AUTO_MS}ms`,
                            animationPlayState: paused ? 'paused' : 'running',
                          }}
                        />
                      </span>
                    ) : null}
                  </motion.button>
                )
              })}
            </div>
          </div>

          {/* Expanded detail */}
          <div
            id="journey-capability-panel"
            role="tabpanel"
            aria-labelledby={`journey-capability-${step.word}`}
            className="relative min-h-0 flex-1"
            aria-live="polite"
          >
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              <motion.div
                key={step.word}
                custom={direction}
                initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.995 }}
                transition={{ duration: 0.34, ease: EASE }}
                style={{ ['--journey-accent' as string]: palette.accent }}
                className={cn(
                  'flex h-full min-h-[200px] flex-col items-center justify-center gap-4 rounded-[20px] border border-white/70 px-5 py-5 sm:flex-row sm:gap-8 sm:px-8 sm:py-6',
                  palette.wash,
                  palette.glow,
                )}
              >
                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <p className={cn('text-[0.72rem] font-semibold uppercase tracking-[0.18em]', palette.ink)}>
                    {step.word}
                  </p>
                  <h3 className="mt-1.5 font-[family-name:var(--font-display)] text-[clamp(1.2rem,2.4vw,1.55rem)] font-bold leading-[1.15] tracking-tight text-[color:var(--t1)] text-balance">
                    {step.title}
                  </h3>
                  <p className="mx-auto mt-2 max-w-[40ch] text-[0.9rem] leading-relaxed text-[color:var(--t2)] text-pretty sm:mx-0">
                    {step.caption}
                  </p>
                </div>
                <div className="w-full max-w-[16rem] shrink-0 sm:w-[15rem]">
                  <JourneyStepMetaphor id={step.metaphor} />
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex shrink-0 justify-center">
            <BookDemoButton className="inline-flex h-11 min-w-[11.5rem] items-center justify-center rounded-xl bg-[color:var(--blue)] px-6 text-[0.95rem] font-semibold text-white shadow-[0_10px_24px_-10px_rgba(47,111,224,0.5)] transition-colors hover:bg-[color:var(--blue-h)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40">
              Book a discovery call
              <ArrowUpRight className="ml-2 size-4" aria-hidden />
            </BookDemoButton>
          </div>
        </div>
      </motion.div>
    </section>
  )
}
