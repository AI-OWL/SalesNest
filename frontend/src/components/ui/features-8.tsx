'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  ClipboardX,
  Clock,
  DollarSign,
  DoorOpen,
  EyeOff,
  FileX,
  HelpCircle,
  Hourglass,
  LineChart,
  Pause,
  Play,
  Shuffle,
  TrendingDown,
  UserCheck,
  UserMinus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ProblemIsometricScene } from '@/components/landing/ProblemIsometricScene'
import type { ProblemScene } from '@/components/ui/problemCartoon'

type Problem = {
  metric: string
  title: string
  body: string
  icon: LucideIcon
  scene: ProblemScene
}

type Tab = {
  key: string
  label: string
  icon: LucideIcon
  items: Problem[]
}

const TABS: Tab[] = [
  {
    key: 'reps',
    label: 'Reps',
    icon: UsersRound,
    items: [
      { metric: '4×', title: 'Every rep sells differently', body: 'Same company, four talk tracks. New hires just copy whoever is loudest.', icon: Shuffle, scene: 'diverge' },
      { metric: 'Late', title: 'Weak spots surface too late', body: 'Discovery gaps stay hidden until the deal is already going cold.', icon: Clock, scene: 'late' },
      { metric: 'Live', title: 'Reps practice on real buyers', body: 'Hard objections get tried for the first time on an actual prospect.', icon: AlertTriangle, scene: 'live' },
      { metric: '3.2mo', title: 'Ramp eats three months of salary', body: 'New hires take over three months before they carry real pipeline.', icon: Hourglass, scene: 'ramp' },
      { metric: 'Unused', title: 'Scripts gather dust in Drive', body: 'The official playbook sits unread while reps wing every call.', icon: FileX, scene: 'dust' },
      { metric: 'Guess', title: 'Objection handling is guesswork', body: 'Nobody knows which response actually works until the deal is lost.', icon: HelpCircle, scene: 'guess' },
    ],
  },
  {
    key: 'managers',
    label: 'Managers',
    icon: UserCheck,
    items: [
      { metric: '1:12', title: 'Coaching doesn’t scale', body: 'One manager, a dozen seats. You coach who you can see, not who needs it most.', icon: UsersRound, scene: 'scale' },
      { metric: 'None', title: 'No shared scorecard', body: 'Admins can’t tell who’s ready to carry a quota. Gut feel replaces evidence.', icon: ClipboardX, scene: 'scorecard' },
      { metric: 'Unread', title: 'Playbooks die in Drive', body: 'The official deck sits unread while new hires copy the nearest peer.', icon: FileX, scene: 'unread' },
      { metric: 'Late', title: 'Forecasts lie until quarter end', body: 'Skill gaps hide in the pipeline until you can’t hire your way out of it.', icon: LineChart, scene: 'forecast' },
      { metric: 'Invisible', title: 'Quiet reps never get seen', body: 'The ones who need coaching most rarely raise their hand for it.', icon: EyeOff, scene: 'quiet' },
      { metric: 'Gone', title: 'Institutional knowledge walks out', body: 'When your best coach leaves, their method leaves with them.', icon: DoorOpen, scene: 'exit' },
    ],
  },
  {
    key: 'owners',
    label: 'Owners',
    icon: DollarSign,
    items: [
      { metric: '41%', title: 'Churn resets the clock', body: 'Teams lose nearly half the floor every year, and ramp starts over.', icon: DollarSign, scene: 'churn' },
      { metric: '84%', title: 'Revenue leaks quietly', body: 'Missed quota shows up on the forecast long after the call went cold.', icon: TrendingDown, scene: 'leak' },
      { metric: 'Gone', title: 'Tribal knowledge walks out', body: 'When a top rep leaves, the talk track that worked leaves with them.', icon: DoorOpen, scene: 'exit' },
      { metric: '3.1mo', title: 'New seats cost months before they pay back', body: 'Every hire is a bet that takes a quarter to know if it paid off.', icon: Hourglass, scene: 'ramp' },
      { metric: '$157K', title: 'One seat costs more to replace than to keep', body: 'Sourcing, ramp, and lost pipeline add up fast across a full cycle.', icon: UserMinus, scene: 'cost' },
      { metric: 'Delayed', title: 'Owners see the damage last', body: 'Ramp, churn, and missed number show up on the P&L a quarter late.', icon: EyeOff, scene: 'delayed' },
    ],
  },
]

const EASE = [0.22, 1, 0.36, 1] as const
const STEP_MS = 3200
/** Shows three numbered points at a time (01–03, then 04–06) matching the Native integration layout. */
const SET_SIZE = 3

export function Features({
  scrollRootRef,
}: {
  scrollRootRef?: RefObject<HTMLElement | null>
}) {
  const reduceMotion = useReducedMotion() ?? false
  const rootRef = useRef<HTMLDivElement>(null)
  const [tabIndex, setTabIndex] = useState(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [inView, setInView] = useState(false)

  const tab = TABS[tabIndex]!
  const items = tab.items
  const active = items[activeIndex]!
  const setStart = Math.floor(activeIndex / SET_SIZE) * SET_SIZE
  const visibleSet = items.slice(setStart, setStart + SET_SIZE)
  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      {
        root: scrollRootRef?.current ?? null,
        threshold: 0.35,
      },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [scrollRootRef])

  useEffect(() => {
    if (reduceMotion || !playing || !inView) return
    const id = window.setTimeout(() => {
      if (activeIndex < items.length - 1) {
        setActiveIndex(activeIndex + 1)
      } else {
        setTabIndex((tabIndex + 1) % TABS.length)
        setActiveIndex(0)
      }
    }, STEP_MS)
    return () => window.clearTimeout(id)
  }, [activeIndex, inView, items.length, playing, reduceMotion, tabIndex])

  return (
    <div ref={rootRef} className="flex w-full flex-col items-center">
      {/* Role tabs */}
      <div
        role="tablist"
        aria-label="Who feels this"
        className="mb-4 inline-flex items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] p-1 lg:mb-5"
      >
        {TABS.map((t, i) => {
          const selected = i === tabIndex
          const TabIcon = t.icon
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setTabIndex(i)
                setActiveIndex(0)
              }}
              className={cn(
                'relative inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[0.82rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50',
                selected
                  ? 'bg-[color:var(--blue)] text-white'
                  : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
              )}
            >
              <TabIcon className="size-3.5" aria-hidden />
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Native integration 2-column split: numbered points left, isometric panel right */}
      <div className="grid w-full items-center gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-10">
        <AnimatePresence mode="wait" initial={false}>
          <motion.ol
            key={`${tab.key}-${setStart}`}
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: EASE }}
            className="flex flex-col gap-5 sm:gap-6"
          >
            {visibleSet.map((item, offset) => {
              const index = setStart + offset
              const revealed = index <= activeIndex
              const isCurrent = index === activeIndex
              return (
                <motion.li
                  key={item.title}
                  initial={reduceMotion ? false : { opacity: 0.28, y: 6 }}
                  animate={{
                    opacity: isCurrent ? 1 : revealed ? 0.58 : 0.24,
                    y: 0,
                  }}
                  transition={{ duration: 0.3, ease: EASE }}
                >
                  <button
                    type="button"
                    tabIndex={revealed ? 0 : -1}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => setActiveIndex(index)}
                    className={cn(
                      'flex w-full items-start gap-5 rounded-xl text-left transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50',
                      !revealed && 'pointer-events-none',
                    )}
                  >
                    <span className="w-7 shrink-0 text-[1rem] font-medium leading-snug tabular-nums text-[color:var(--t1)]">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[1.06rem] font-medium leading-snug tracking-[-0.015em] text-[color:var(--t1)]">
                        {item.title}
                      </span>
                      <span className="mt-1.5 block max-w-[44ch] text-[0.88rem] leading-relaxed text-[color:var(--t2)]">
                        {item.body}
                      </span>
                    </span>
                  </button>
                </motion.li>
              )
            })}
          </motion.ol>
        </AnimatePresence>

        <div className="relative flex h-[clamp(230px,32vh,340px)] w-full items-center justify-center overflow-hidden rounded-[24px] border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-[0_24px_48px_-28px_color-mix(in_oklab,var(--blue)_45%,transparent)] lg:h-[clamp(290px,44vh,410px)]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${tab.key}-${activeIndex}`}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.32, ease: EASE }}
              className="absolute inset-0"
            >
              <ProblemIsometricScene icon={active.icon} scene={active.scene} metric={active.metric} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Progress dots + play/pause */}
      <div className="mt-3 flex items-center gap-1 lg:mt-4">
        {items.map((item, i) => (
          <button
            key={item.title}
            type="button"
            aria-label={`Show point ${i + 1}: ${item.title}`}
            aria-current={i === activeIndex ? 'step' : undefined}
            onClick={() => setActiveIndex(i)}
            className="group flex h-6 items-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50"
          >
            <span
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                i === activeIndex
                  ? 'w-6 bg-[color:var(--blue)]'
                  : 'w-1.5 bg-[color:var(--line2)] group-hover:bg-[color:var(--t2)]',
              )}
            />
          </button>
        ))}
        {reduceMotion ? null : (
          <button
            type="button"
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={() => setPlaying((p) => !p)}
            className="ml-1 flex size-6 items-center justify-center rounded-full text-[color:var(--t2)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50"
          >
            {playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
          </button>
        )}
      </div>
    </div>
  )
}

export default Features
