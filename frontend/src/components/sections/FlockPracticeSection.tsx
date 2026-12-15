'use client'

import { useRef, useState, type RefObject } from 'react'
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from 'framer-motion'
import { EyebrowPill } from '@/components/landing/DribbblePrimitives'
import { IsometricSceneIllustration } from '@/components/landing/IsometricIllustrations'

type DeckItem = {
  id: string
  tag: string
  title: string
  body: string
  detail: string
  iso: 'layers' | 'nodes' | 'shield' | 'cylinder'
  restRotate: number
}

const DECK_CARDS: DeckItem[] = [
  {
    id: 'flock',
    tag: 'The Flock · +12 sharing today',
    title: 'The Flock',
    body: 'Collaborate, appreciate, and share experience. Wins stay on the floor. News keeps every seat current.',
    detail: 'Priya N. · Hit "price is too high" on the EV charger. Closed with the TCO talk track.',
    iso: 'layers',
    restRotate: 0,
  },
  {
    id: 'deal',
    tag: '01 · Before the next call',
    title: 'Know the deal',
    body: 'Listing, price, buyer need, and known pushback in one brief.',
    detail: 'Reps walk in ready, not guessing.',
    iso: 'nodes',
    restRotate: -2.4,
  },
  {
    id: 'pushback',
    tag: '02 · Before the next call',
    title: 'Know the pushback',
    body: 'Objections and talk tracks ready before you dial.',
    detail: 'New competitor package hit the floor · EV incentive brief just refreshed.',
    iso: 'shield',
    restRotate: 2.2,
  },
  {
    id: 'desk',
    tag: '03 · Practice desk',
    title: 'Practice once',
    body: 'Before a live call, reps walk in knowing the deal, the objections, and one practiced answer. Less surprise. More control.',
    detail: 'A short voice scene on that call, not a generic course.',
    iso: 'cylinder',
    restRotate: -1.6,
  },
]

const EASE = [0.22, 1, 0.36, 1] as const

/**
 * Flock + Practice desk — Seamless scroll-driven 3D card deck:
 * scrolling advances cleanly from card 01 → 04 with zero text ghosting or heading overlap,
 * backed by crisp fanned white deck layers.
 */
export function FlockPracticeSection({
  scrollRootRef,
}: {
  scrollRootRef?: RefObject<HTMLElement | null>
}) {
  const sectionRef = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion() ?? false
  const [activeIndex, setActiveIndex] = useState(0)

  const { scrollYProgress } = useScroll({
    container: scrollRootRef,
    target: sectionRef,
    offset: ['start start', 'end end'],
  })

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    const next = Math.min(DECK_CARDS.length - 1, Math.max(0, Math.floor(latest * DECK_CARDS.length)))
    setActiveIndex((prev) => (prev === next ? prev : next))
  })

  const jumpToCard = (idx: number) => {
    setActiveIndex(idx)
    const root = scrollRootRef?.current
    const section = sectionRef.current
    if (!root || !section) return
    const scrollable = Math.max(1, section.offsetHeight - root.clientHeight)
    const targetProgress = (idx + 0.15) / DECK_CARDS.length
    root.scrollTo({
      top: section.offsetTop + scrollable * targetProgress,
      behavior: 'smooth',
    })
  }

  if (reduceMotion) {
    return (
      <section
        id="floor-tools"
        className="relative z-10 overflow-x-clip bg-[#F6F7FA] py-20 sm:py-28"
        aria-label="Flock and Practice desk"
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center px-5 sm:px-8">
          <EyebrowPill>Floor tools</EyebrowPill>
          <h2 className="mt-6 text-center font-display text-[clamp(1.85rem,4vw,3.1rem)] font-normal leading-[1.1] tracking-[-0.032em] text-[#020202]">
            Share what works. <span className="text-[#8E8F98]">Prep the next call.</span>
          </h2>
          <div className="mt-12 grid w-full grid-cols-1 gap-6 md:grid-cols-2">
            {DECK_CARDS.map((card) => (
              <div
                key={card.id}
                className="flex flex-col justify-between rounded-[28px] border border-black/[0.06] bg-white p-7 shadow-[0_20px_50px_-24px_rgba(34,70,212,0.12)]"
              >
                <div className="h-[170px]">
                  <IsometricSceneIllustration variant={card.iso} />
                </div>
                <div className="mt-4">
                  <p className="text-[0.74rem] font-medium text-[#4F9EE4]">{card.tag}</p>
                  <h3 className="mt-1 font-display text-[1.2rem] font-medium text-[#020202]">{card.title}</h3>
                  <p className="mt-2 text-[0.9rem] leading-relaxed text-[#5F6063]">{card.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    )
  }

  const active = DECK_CARDS[activeIndex] ?? DECK_CARDS[0]!

  return (
    <section
      ref={sectionRef}
      id="floor-tools"
      className="relative z-10 min-h-[280vh] bg-[#F6F7FA]"
      aria-label="Flock and Practice desk"
    >
      <div className="sticky top-0 flex min-h-screen w-full flex-col items-center justify-center overflow-hidden px-5 py-16 sm:px-8">
        <EyebrowPill>Floor tools</EyebrowPill>

        <h2 className="mt-4 text-center font-display text-[clamp(1.95rem,4.4vw,3.35rem)] font-semibold leading-[1.08] tracking-[-0.035em] text-[#020202] text-balance">
          Share <span className="text-[#A2A2A8]">what works.</span>{' '}
          <span className="text-[#A2A2A8]">Prep</span> the next call.
        </h2>

        {/* Seamless fanned 3D card deck: clean backing layers + single opaque active card */}
        <div className="relative mt-8 h-[420px] w-full max-w-[400px] sm:mt-10 sm:h-[440px] sm:max-w-[430px]">
          {/* Decorative fanned backing cards (no text, so zero ghosting) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 translate-y-3 rotate-[3deg] scale-[0.94] rounded-[28px] border border-black/[0.05] bg-white/80 shadow-[0_18px_40px_-24px_rgba(34,70,212,0.12)]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 translate-y-1.5 -rotate-[2.5deg] scale-[0.97] rounded-[28px] border border-black/[0.055] bg-white/95 shadow-[0_22px_50px_-24px_rgba(34,70,212,0.14)]"
          />

          <AnimatePresence mode="wait" initial={false}>
            <motion.article
              key={active.id}
              initial={{ opacity: 0, y: 26, scale: 0.96, rotate: active.restRotate }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, y: -32, scale: 0.96, rotate: activeIndex % 2 === 0 ? -3 : 3 }}
              transition={{ duration: 0.28, ease: EASE }}
              className="relative z-10 flex h-full w-full flex-col justify-between rounded-[28px] border border-black/[0.06] bg-white p-7 shadow-[0_26px_64px_-26px_rgba(34,70,212,0.16)] sm:p-8"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-[#F2F7FF] px-3 py-1 text-[0.72rem] font-medium text-[#4F9EE4]">
                  {active.tag}
                </span>
                <span className="font-mono text-[0.72rem] text-[#A2A2A8]">
                  {String(activeIndex + 1).padStart(2, '0')} / {String(DECK_CARDS.length).padStart(2, '0')}
                </span>
              </div>

              <div className="my-2 flex h-[195px] items-center justify-center">
                <IsometricSceneIllustration variant={active.iso} />
              </div>

              <div className="text-left">
                <h3 className="font-display text-[1.22rem] font-medium tracking-[-0.02em] text-[#020202]">
                  {active.title}
                </h3>
                <p className="mt-2 text-[0.9rem] leading-relaxed text-[#5F6063]">{active.body}</p>
                <p className="mt-3 rounded-xl bg-[#F6F7FA] px-3.5 py-2 text-[0.78rem] leading-snug text-[#5F6063]">
                  {active.detail}
                </p>
              </div>
            </motion.article>
          </AnimatePresence>
        </div>

        {/* Clickable step indicator pills */}
        <div className="mt-7 flex items-center gap-2" role="tablist" aria-label="Floor tool cards">
          {DECK_CARDS.map((card, idx) => {
            const isCurrent = idx === activeIndex
            return (
              <button
                key={card.id}
                type="button"
                role="tab"
                aria-selected={isCurrent}
                aria-label={`Show ${card.title}`}
                onClick={() => jumpToCard(idx)}
                className={
                  isCurrent
                    ? 'h-2 w-7 rounded-full bg-[#4F9EE4] transition-all duration-300'
                    : 'h-2 w-2 rounded-full bg-[#D0D5E2] transition-all duration-300 hover:bg-[#9BA5BC]'
                }
              />
            )
          })}
        </div>
      </div>
    </section>
  )
}

export default FlockPracticeSection
