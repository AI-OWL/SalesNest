'use client'

import { useState, type RefObject } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  GraduationCap,
  Headphones,
  LineChart,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import {
  EyebrowPill,
  LimeRevealCard,
  LUMINOUS_PILL_CTA,
} from '@/components/landing/DribbblePrimitives'

type JourneyStep = {
  word: string
  title: string
  caption: string
  icon: LucideIcon
}

const STEPS: JourneyStep[] = [
  {
    word: 'Capture',
    title: 'One living source of truth',
    caption:
      'No more digging through decks, threads, and tribal memory. Your playbook, captured once and kept current.',
    icon: BookOpen,
  },
  {
    word: 'Train',
    title: 'Training built from your playbook',
    caption:
      'Skip the shadow and hope onboarding. SalesNest turns your playbook into modules and drills automatically.',
    icon: GraduationCap,
  },
  {
    word: 'Practice',
    title: 'Rehearse before it counts',
    caption:
      'The first hard objection used to land on a real buyer. Now reps rehearse it first.',
    icon: Headphones,
  },
  {
    word: 'Readiness',
    title: 'See who is ready, and why',
    caption:
      'Readiness used to be a guess. Now managers know exactly where every rep stands.',
    icon: Target,
  },
  {
    word: 'Coach',
    title: 'Coach the whole floor',
    caption:
      'Attention used to go to whoever was loudest. Now it’s one system for every tenure.',
    icon: Users,
  },
  {
    word: 'Prove',
    title: 'Prove what works',
    caption:
      'Problems used to show up after the quarter closed. Now the signal shows up before the forecast risk.',
    icon: LineChart,
  },
]

/**
 * How we work differently — Dribbble 3-column Lime Semi-Circle Hover Cards.
 * Hovering or clicking any card smoothly lifts the #D8F79A lime dome to reveal its description.
 */
export function Journey({ scrollRootRef: _scrollRootRef }: { scrollRootRef?: RefObject<HTMLElement | null> }) {
  const [activeIndex, setActiveIndex] = useState<number>(1)

  return (
    <section
      id="journey"
      className="relative z-10 overflow-hidden bg-[#F6F7FA] py-20 sm:py-28"
      aria-label="How SalesNest works differently"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center px-5 sm:px-8">
        <header className="mx-auto max-w-2xl text-center">
          <EyebrowPill>How we work differently</EyebrowPill>
          <h2 className="mt-6 font-display text-[clamp(1.85rem,4vw,3.15rem)] font-semibold leading-[1.1] tracking-[-0.032em] text-[#020202] text-balance">
            Same floor.{' '}
            <span className="text-[#8E8F98]">A different way to ramp.</span>
          </h2>
        </header>

        <div className="mt-12 grid w-full grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((step, i) => {
            const Icon = step.icon
            return (
              <LimeRevealCard
                key={step.word}
                indexLabel={String(i + 1).padStart(2, '0')}
                title={step.title}
                subtitle={step.word}
                description={step.caption}
                active={activeIndex === i}
                onSelect={() => setActiveIndex(i)}
                icon={<Icon className="size-5" strokeWidth={1.85} aria-hidden />}
              />
            )
          })}
        </div>

        <div className="mt-12 flex justify-center">
          <BookDemoButton className={LUMINOUS_PILL_CTA}>
            Book a discovery call
            <ArrowUpRight className="size-4" aria-hidden />
          </BookDemoButton>
        </div>
      </div>
    </section>
  )
}
