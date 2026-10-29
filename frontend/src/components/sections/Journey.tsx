'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import {
  ImageIcon,
  ArrowUpRight,
  BookOpenCheck,
  BrainCircuit,
  Check,
  LineChart,
  Mic2,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { LandingSectionBackdrop } from '@/components/landing/LandingSectionBackdrop'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'
import { LANDING_STORY_EVENT, type LandingStoryEventDetail } from '@/hooks/useLandingSectionSnap'
import { cn } from '@/lib/utils'

type JourneyStep = {
  word: string
  icon: LucideIcon
  old: { quote: string; notes: string[]; caption: string }
  next: { title: string; caption: string; image: string }
}

const STEPS: JourneyStep[] = [
  {
    word: 'Capture',
    icon: BrainCircuit,
    old: {
      quote: 'The playbook is a 40-slide deck nobody opens.',
      notes: ['playbook_FINAL_v7.pdf', 'Slack threads', '“Ask Dave”'],
      caption: 'Knowledge scattered across decks, threads, and people.',
    },
    next: {
      title: 'One living source of truth',
      caption: 'Your playbook, captured once and kept current.',
      image: '/landing/journey/capture.png',
    },
  },
  {
    word: 'Train',
    icon: BookOpenCheck,
    old: {
      quote: 'Shadow a senior rep and hope it sticks.',
      notes: ['Ride-alongs', 'Week-one slide dump', 'Friday quiz'],
      caption: 'Onboarding depends on who you sit next to.',
    },
    next: {
      title: 'Training built from your playbook',
      caption: 'Hatch turns knowledge into modules and drills.',
      image: '/landing/journey/train.png',
    },
  },
  {
    word: 'Practice',
    icon: Mic2,
    old: {
      quote: 'A rep’s first hard objection is with a real buyer.',
      notes: ['Quarterly role-play', 'Awkward peer mocks', 'Live-fire learning'],
      caption: 'Reps learn on revenue.',
    },
    next: {
      title: 'Rehearse before it counts',
      caption: 'Hard calls practiced before revenue is on the line.',
      image: '/landing/journey/practice.png',
    },
  },
  {
    word: 'Readiness',
    icon: ShieldCheck,
    old: {
      quote: 'Is she ready? Gut feel says probably.',
      notes: ['1:1 vibes', 'Lagging quota data', 'Spreadsheet scores'],
      caption: 'Readiness is a guess until the number lands.',
    },
    next: {
      title: 'See who is ready, and why',
      caption: 'Managers know where every rep stands.',
      image: '/landing/journey/readiness.png',
    },
  },
  {
    word: 'Coach',
    icon: Users,
    old: {
      quote: 'Coaching goes to whoever is loudest that week.',
      notes: ['New hires only', 'Tenured reps left alone', 'Ad-hoc feedback'],
      caption: 'Attention is uneven across the floor.',
    },
    next: {
      title: 'Coach the whole floor',
      caption: 'One system for every tenure.',
      image: '/landing/journey/coach.png',
    },
  },
  {
    word: 'Prove',
    icon: LineChart,
    old: {
      quote: 'You find out what failed when the deal slips.',
      notes: ['Post-mortems', 'Missed forecast', 'Guessing at the cause'],
      caption: 'Problems show up after the quarter.',
    },
    next: {
      title: 'Prove what works',
      caption: 'Signals show up before forecast risk, not after.',
      image: '/landing/journey/prove.png',
    },
  },
]

const LAST = STEPS.length - 1
const EASE = [0.19, 1, 0.22, 1] as const
const NOTE_TILT = ['-rotate-2', 'rotate-[1.5deg]', '-rotate-1']

function railStyle(distance: number) {
  if (distance === 0) return 'text-slate-900'
  if (distance === 1) return 'text-slate-900/25 hover:text-slate-900/45'
  if (distance === 2) return 'text-slate-900/[0.12] hover:text-slate-900/30'
  return 'text-slate-900/[0.06]'
}

function OldWayCard({ step }: { step: JourneyStep }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-[#f6f5f1] shadow-[0_20px_44px_-28px_rgba(15,23,42,0.35)]">
      <div className="relative z-[1] flex items-center gap-1.5 border-b border-slate-900/[0.06] bg-white/40 px-4 py-2.5">
        <span className="size-2 rounded-full bg-slate-300/70" aria-hidden />
        <span className="size-2 rounded-full bg-slate-300/70" aria-hidden />
        <span className="size-2 rounded-full bg-slate-300/70" aria-hidden />
        <span className="ml-2 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-slate-400">
          Shared drive · {step.word}
        </span>
      </div>
      <div
        className="pointer-events-none absolute inset-0 top-9 bg-[repeating-linear-gradient(180deg,transparent_0,transparent_27px,rgba(15,23,42,0.05)_27px,rgba(15,23,42,0.05)_28px)]"
        aria-hidden
      />
      <div className="relative flex min-h-0 flex-1 flex-col justify-between p-5 sm:p-6">
        <p className="font-[family-name:var(--font-display)] text-[clamp(1rem,1.6vw,1.3rem)] italic leading-snug text-slate-500">
          “{step.old.quote}”
        </p>
        <ul className="mt-5 hidden flex-wrap gap-2.5 md:flex">
          {step.old.notes.map((note, i) => (
            <li
              key={note}
              className={cn(
                'rounded-md bg-[#fdf3c4] px-2.5 py-1.5 font-mono text-[0.7rem] text-slate-600 line-through decoration-rose-400/70 shadow-[0_2px_6px_-2px_rgba(15,23,42,0.18)]',
                NOTE_TILT[i % NOTE_TILT.length],
              )}
            >
              {note}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** App screenshot for a step; shows a placeholder until the file exists in `public/`. */
function NewWayCard({ step }: { step: JourneyStep }) {
  const [failed, setFailed] = useState(false)
  const src = step.next.image

  useEffect(() => setFailed(false), [src])

  if (failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#4f8ef7]/25 bg-[linear-gradient(135deg,#f8fbff,#eef4ff)] p-4 text-center">
        <span className="flex size-10 items-center justify-center rounded-xl bg-white text-[#4f8ef7] shadow-sm ring-1 ring-[#4f8ef7]/15">
          <ImageIcon className="size-5" aria-hidden />
        </span>
        <p className="text-[0.8rem] font-semibold text-slate-600">{step.word} screenshot</p>
        <p className="font-mono text-[0.65rem] text-slate-400">public{src}</p>
      </div>
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl bg-white shadow-[0_24px_56px_-28px_rgba(79,142,247,0.45),0_16px_40px_-24px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/[0.06]">
      <Image
        src={src}
        alt={`SalesNest ${step.word}: ${step.next.title}`}
        fill
        sizes="(min-width: 768px) 52vw, 100vw"
        className="object-contain object-top"
        onError={() => setFailed(true)}
      />
    </div>
  )
}

/**
 * Landing section 3 — pinned scroll story. Each wheel gesture inside the screen
 * advances one step; past either end, the landing snap moves to the next section.
 */
export function Journey() {
  const sectionRef = useRef<HTMLElement>(null)
  const scrollRoot = useLandingScrollRoot()
  const reduceMotion = useReducedMotion() ?? false
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState<1 | -1>(1)
  const indexRef = useRef(0)
  const mobileRailRef = useRef<HTMLDivElement>(null)
  const step = STEPS[index]!

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    container: scrollRoot,
    offset: ['start end', 'start 0.25'],
  })
  const sectionLift = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [32, 0])
  const sectionOpacity = useTransform(scrollYProgress, [0, 0.5], reduceMotion ? [1, 1] : [0.65, 1])

  const pick = useCallback((i: number) => {
    const clamped = Math.min(LAST, Math.max(0, i))
    setDirection(clamped >= indexRef.current ? 1 : -1)
    indexRef.current = clamped
    setIndex(clamped)
  }, [])

  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const onStory = (event: Event) => {
      const { direction: dir } = (event as CustomEvent<LandingStoryEventDetail>).detail
      const target = indexRef.current + dir
      if (target < 0 || target > LAST) return
      event.preventDefault()
      pick(target)
    }
    el.addEventListener(LANDING_STORY_EVENT, onStory)
    return () => el.removeEventListener(LANDING_STORY_EVENT, onStory)
  }, [pick])

  // Arriving from below should resume at the last step so scrolling back up reads in reverse.
  useEffect(() => {
    const target = sectionRef.current
    if (!target) return
    let visible = false
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        if (entry.isIntersecting && !visible) {
          const fromBelow = entry.boundingClientRect.top < 0
          indexRef.current = fromBelow ? LAST : 0
          setDirection(fromBelow ? -1 : 1)
          setIndex(indexRef.current)
        }
        visible = entry.isIntersecting
      },
      { root: scrollRoot.current ?? undefined, rootMargin: '-1px 0px', threshold: 0 },
    )
    io.observe(target)
    return () => io.disconnect()
  }, [scrollRoot])

  useEffect(() => {
    const rail = mobileRailRef.current
    const active = rail?.children[index] as HTMLElement | undefined
    if (!rail || !active || rail.offsetParent === null) return
    rail.scrollTo({
      left: active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2,
      behavior: reduceMotion ? 'auto' : 'smooth',
    })
  }, [index, reduceMotion])

  const cardMotion = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: direction * 28, scale: 0.97, filter: 'blur(6px)' },
        animate: { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' },
        exit: { opacity: 0, y: direction * -20, scale: 0.98, filter: 'blur(4px)' },
        transition: { duration: 0.5, ease: EASE },
      }

  const captionMotion = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -4 },
        transition: { duration: 0.35, ease: EASE },
      }

  return (
    <section
      ref={sectionRef}
      id="journey"
      data-landing-story
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-hidden"
      aria-label="How SalesNest works differently"
    >
      <LandingSectionBackdrop variant="flow" scrollProgress={reduceMotion ? undefined : scrollYProgress} />

      <motion.div
        style={{ y: sectionLift, opacity: sectionOpacity }}
        className="relative z-10 flex h-full min-h-0 w-full flex-col justify-center px-[clamp(16px,4vw,40px)] pb-[clamp(0.75rem,2vh,1.25rem)] pt-[calc(4rem+clamp(0.5rem,1.5vh,1rem))]"
      >
        <div className="mx-auto flex w-full max-w-[84rem] min-h-0 flex-col gap-[clamp(1rem,2.6vh,1.75rem)]">
          <header className="reveal mb-[clamp(0.25rem,1.6vh,1rem)] text-center">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-[#2f6fe0] sm:text-[0.72rem]">
              How we work differently
            </p>
            <h2 className="reveal reveal-delay-1 mt-[clamp(0.5rem,1.6vh,1rem)] font-[family-name:var(--font-display)] text-[clamp(1.6rem,min(3.6vw,5.2vh),3rem)] font-bold leading-[1.06] tracking-tight text-slate-900 text-balance">
              Same floor. <span className="text-[#2f6fe0]">A different way to ramp.</span>
            </h2>
          </header>

          {/* Mobile rail */}
          <div
            ref={mobileRailRef}
            className="reveal reveal-delay-2 relative -mx-1 flex gap-5 overflow-x-auto px-1 [-ms-overflow-style:none] [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
            role="tablist"
            aria-label="How we work, step by step"
          >
            {STEPS.map((s, i) => (
              <button
                key={s.word}
                type="button"
                role="tab"
                aria-selected={i === index}
                onClick={() => pick(i)}
                className={cn(
                  'shrink-0 font-[family-name:var(--font-display)] text-xl transition-colors duration-300',
                  railStyle(Math.min(Math.abs(i - index), 1)),
                )}
              >
                {s.word}
              </button>
            ))}
          </div>

          <div
            className="reveal reveal-delay-2 grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(9rem,11rem)_minmax(0,1fr)] md:items-stretch md:gap-[clamp(0.75rem,2vw,1.75rem)]"
            role="tabpanel"
            aria-live="polite"
            aria-label={`Step ${index + 1} of ${STEPS.length}: ${step.word}`}
          >
            <figure className="flex min-w-0 flex-col gap-2.5">
              <figcaption className="flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-slate-500 ring-1 ring-inset ring-slate-900/[0.08]">
                  <span className="flex size-4 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                    <X className="size-2.5" strokeWidth={3} aria-hidden />
                  </span>
                  The old way
                </span>
              </figcaption>
              <div className="relative md:min-h-0 md:flex-1">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={`old-${index}`} className="h-full" {...cardMotion}>
                    <OldWayCard step={step} />
                  </motion.div>
                </AnimatePresence>
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={`old-cap-${index}`}
                  className="hidden min-h-[2.5rem] text-center text-[0.88rem] leading-relaxed text-slate-500 md:block"
                  {...captionMotion}
                >
                  {step.old.caption}
                </motion.p>
              </AnimatePresence>
            </figure>

            {/* Desktop rail */}
            <div className="relative hidden flex-col pb-[3.15rem] pt-[2.6rem] md:flex">
              <div
                className="relative min-h-0 flex-1 overflow-hidden [--rail-item:clamp(3rem,7.5vh,4.25rem)] [mask-image:linear-gradient(to_bottom,transparent,black_22%,black_78%,transparent)]"
                role="tablist"
                aria-label="How we work, step by step"
                aria-orientation="vertical"
              >
                <ol
                  className="absolute inset-x-0 top-[calc(50%-var(--rail-item)/2)] transition-transform duration-700 ease-[cubic-bezier(0.19,1,0.22,1)] motion-reduce:transition-none"
                  style={{ transform: `translateY(calc(${-index} * var(--rail-item)))` }}
                >
                  {STEPS.map((s, i) => (
                    <li key={s.word} className="flex h-[var(--rail-item)] items-center justify-center">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={i === index}
                        tabIndex={i === index ? 0 : -1}
                        onClick={() => pick(i)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault()
                            pick(index + 1)
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault()
                            pick(index - 1)
                          }
                        }}
                        className={cn(
                          'font-[family-name:var(--font-display)] text-[clamp(1.35rem,2.1vw,2rem)] whitespace-nowrap leading-none tracking-tight outline-none transition-colors duration-500 focus-visible:underline focus-visible:decoration-[#4f8ef7] focus-visible:underline-offset-8',
                          railStyle(Math.abs(i - index)),
                        )}
                      >
                        {s.word}
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <figure className="flex min-w-0 flex-col gap-2.5">
              <figcaption className="flex justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf1ff] px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-[#2f6fe0] ring-1 ring-inset ring-[#4f8ef7]/20">
                  <span className="flex size-4 items-center justify-center rounded-full bg-[#2f6fe0] text-white">
                    <Check className="size-2.5" strokeWidth={3} aria-hidden />
                  </span>
                  With SalesNest
                </span>
              </figcaption>
              <div className="relative aspect-[1.55]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={`new-${index}`} className="h-full" {...cardMotion}>
                    <NewWayCard step={step} />
                  </motion.div>
                </AnimatePresence>
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={`new-cap-${index}`}
                  className="hidden min-h-[2.5rem] text-center text-[0.88rem] font-medium leading-relaxed text-slate-700 md:block"
                  {...captionMotion}
                >
                  {step.next.caption}
                </motion.p>
              </AnimatePresence>
            </figure>
          </div>

          <div
            className={cn(
              'flex justify-center transition-all duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] motion-reduce:transition-none',
              index === LAST ? 'translate-y-0 opacity-100' : 'pointer-events-none invisible translate-y-2 opacity-0',
            )}
            aria-hidden={index !== LAST}
          >
            <BookDemoButton className="inline-flex h-11 min-w-[11.5rem] items-center justify-center rounded-xl bg-[var(--teal)] px-6 text-[0.95rem] font-semibold text-white shadow-sm transition-colors hover:bg-[color:var(--brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/40">
              Book a discovery call
              <ArrowUpRight className="ml-2 size-4" aria-hidden />
            </BookDemoButton>
          </div>
        </div>
      </motion.div>
    </section>
  )
}
