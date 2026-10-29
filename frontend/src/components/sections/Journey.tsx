'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { LandingSectionBackdrop } from '@/components/landing/LandingSectionBackdrop'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { useLandingScrollRoot } from '@/hooks/useLandingScrollRoot'
import { cn } from '@/lib/utils'

type JourneyStep = {
  word: string
  title: string
  caption: string
  image: string
}

const STEPS: JourneyStep[] = [
  {
    word: 'Capture',
    title: 'One living source of truth',
    caption: 'No more digging through decks, threads, and tribal memory — your playbook, captured once and kept current.',
    image: '/landing/journey/capture.png',
  },
  {
    word: 'Train',
    title: 'Training built from your playbook',
    caption: 'Skip the shadow-and-hope onboarding. Hatch turns your playbook into modules and drills automatically.',
    image: '/landing/journey/train.png',
  },
  {
    word: 'Practice',
    title: 'Rehearse before it counts',
    caption: 'The first hard objection used to land on a real buyer. Now reps rehearse it first.',
    image: '/landing/journey/practice.png',
  },
  {
    word: 'Readiness',
    title: 'See who is ready, and why',
    caption: 'Readiness used to be a guess. Now managers know exactly where every rep stands.',
    image: '/landing/journey/readiness.png',
  },
  {
    word: 'Coach',
    title: 'Coach the whole floor',
    caption: 'Attention used to go to whoever was loudest. Now it’s one system for every tenure.',
    image: '/landing/journey/coach.png',
  },
  {
    word: 'Prove',
    title: 'Prove what works',
    caption: 'Problems used to show up after the quarter closed. Now the signal shows up before the forecast risk.',
    image: '/landing/journey/prove.png',
  },
]

const EASE = [0.19, 1, 0.22, 1] as const
const AUTO_MS = 4500

/**
 * Landing section 3 — the left list auto-advances through each step and the
 * panel on the right crossfades to match. Clicking a step jumps straight to
 * it and resets the timer; hovering either side pauses the rotation.
 */
export function Journey() {
  const sectionRef = useRef<HTMLElement>(null)
  const scrollRoot = useLandingScrollRoot()
  const reduceMotion = useReducedMotion() ?? false
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const step = STEPS[index]!

  useEffect(() => {
    if (paused || reduceMotion) return
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % STEPS.length)
    }, AUTO_MS)
    return () => window.clearInterval(id)
  }, [paused, reduceMotion])

  const selectStep = (i: number) => setIndex(i)

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    container: scrollRoot,
    offset: ['start end', 'start 0.25'],
  })
  const sectionLift = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [32, 0])
  const sectionOpacity = useTransform(scrollYProgress, [0, 0.5], reduceMotion ? [1, 1] : [0.65, 1])

  const panelMotion = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 14, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1 },
        exit: { opacity: 0, y: -10, scale: 0.98 },
        transition: { duration: 0.45, ease: EASE },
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
        className="relative z-10 flex h-full min-h-0 w-full flex-col justify-center overflow-y-auto px-[clamp(16px,4vw,40px)] pb-[clamp(0.75rem,2vh,1.5rem)] pt-[calc(4rem+clamp(0.5rem,1.5vh,1rem))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div className="mx-auto flex w-full max-w-7xl min-h-0 flex-col gap-[clamp(1rem,2.6vh,1.75rem)]">
          <header className="reveal text-center">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-[#2f6fe0] sm:text-[0.72rem]">
              How we work differently
            </p>
            <h2 className="reveal reveal-delay-1 mt-[clamp(0.5rem,1.6vh,1rem)] font-[family-name:var(--font-display)] text-[clamp(1.6rem,min(3.6vw,5.2vh),3rem)] font-bold leading-[1.06] tracking-tight text-slate-900 text-balance">
              Same floor. <span className="text-[#2f6fe0]">A different way to ramp.</span>
            </h2>
          </header>

          <div
            className="reveal reveal-delay-2 grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-center lg:gap-10"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            <ul className="flex flex-col gap-1">
              {STEPS.map((s, i) => {
                const active = i === index
                return (
                  <li key={s.word}>
                    <button
                      type="button"
                      onClick={() => selectStep(i)}
                      aria-current={active}
                      className={cn(
                        'relative flex w-full items-center gap-3.5 overflow-hidden rounded-xl px-3.5 py-3 text-left transition-colors duration-200 sm:px-4',
                        active ? 'bg-[#eaf1ff]' : 'hover:bg-slate-50',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-7 shrink-0 items-center justify-center rounded-full text-[0.72rem] font-semibold transition-colors duration-200',
                          active ? 'bg-[#2f6fe0] text-white' : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        {i + 1}
                      </span>
                      <span className="min-w-0">
                        <span
                          className={cn(
                            'block text-[0.95rem] font-semibold transition-colors duration-200',
                            active ? 'text-slate-900' : 'text-slate-600',
                          )}
                        >
                          {s.word}
                        </span>
                        <span
                          className={cn(
                            'block text-[0.82rem] leading-snug transition-colors duration-200',
                            active ? 'text-slate-600' : 'text-slate-400',
                          )}
                        >
                          {s.title}
                        </span>
                      </span>
                      {active && !reduceMotion ? (
                        <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#2f6fe0]/15">
                          <span
                            key={index}
                            className="journey-progress-fill block h-full w-full bg-[#2f6fe0]"
                            style={{
                              animationDuration: `${AUTO_MS}ms`,
                              animationPlayState: paused ? 'paused' : 'running',
                            }}
                          />
                        </span>
                      ) : null}
                    </button>

                    {/* Mobile: media expands inline under the active row */}
                    <AnimatePresence initial={false}>
                      {active ? (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.35, ease: EASE }}
                          className="overflow-hidden lg:hidden"
                        >
                          <Card className="relative mx-1 mt-2 aspect-[1.55] overflow-hidden gap-0 border-0 p-0 ring-0 shadow-[0_18px_40px_-20px_rgba(15,23,42,0.35)]">
                            <Image
                              src={s.image}
                              alt={`SalesNest ${s.word}: ${s.title}`}
                              fill
                              sizes="100vw"
                              className="object-cover object-top"
                            />
                          </Card>
                          <p className="mx-1 mt-2.5 text-[0.85rem] leading-relaxed text-slate-600">{s.caption}</p>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </li>
                )
              })}
            </ul>

            {/* Desktop: sticky crossfading panel */}
            <div className="hidden lg:block">
              <Card className="relative aspect-[1.547] w-full overflow-hidden gap-0 border-0 p-0 shadow-[0_32px_70px_-28px_rgba(79,142,247,0.4),0_18px_44px_-24px_rgba(15,23,42,0.2)] ring-0">
                <AnimatePresence mode="wait">
                  <motion.div key={step.word} className="absolute inset-0" {...panelMotion}>
                    <Image
                      src={step.image}
                      alt={`SalesNest ${step.word}: ${step.title}`}
                      fill
                      sizes="58vw"
                      className="object-cover object-top"
                      priority={index === 0}
                    />
                  </motion.div>
                </AnimatePresence>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`badge-${step.word}`}
                    initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3, ease: EASE }}
                    className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-[0.78rem] font-semibold text-[#1d4ed8] shadow-[0_6px_18px_-8px_rgba(15,23,42,0.35)] backdrop-blur-sm"
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#2f6fe0] text-[0.68rem] font-bold text-white">
                      {index + 1}
                    </span>
                    {step.word}
                  </motion.div>
                </AnimatePresence>
              </Card>
              <AnimatePresence mode="wait">
                <motion.p
                  key={step.word}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="mt-3 text-center text-[0.9rem] leading-relaxed text-slate-600"
                >
                  {step.caption}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>

          <div className="flex justify-center">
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
