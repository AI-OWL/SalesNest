'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardX,
  Clock,
  DollarSign,
  DoorOpen,
  EyeOff,
  FileX,
  HelpCircle,
  Hourglass,
  LineChart,
  Shuffle,
  TrendingDown,
  UserCheck,
  UserMinus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { IsometricSceneIllustration } from '@/components/landing/IsometricIllustrations'

type IsoVariant = 'layers' | 'shield' | 'cylinder' | 'nodes' | 'pulse' | 'orbit'

type Problem = {
  metric: string
  title: string
  body: string
  icon: LucideIcon
  iso: IsoVariant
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
      { metric: '4×', title: 'Every rep sells differently', body: 'Same company, four talk tracks. New hires just copy whoever is loudest.', icon: Shuffle, iso: 'nodes' },
      { metric: 'Late', title: 'Weak spots surface too late', body: 'Discovery gaps stay hidden until the deal is already going cold.', icon: Clock, iso: 'pulse' },
      { metric: 'Live', title: 'Reps practice on real buyers', body: 'Hard objections get tried for the first time on an actual prospect.', icon: AlertTriangle, iso: 'shield' },
      { metric: '3.2mo', title: 'Ramp eats three months of salary', body: 'New hires take over three months before they carry real pipeline.', icon: Hourglass, iso: 'cylinder' },
      { metric: 'Unused', title: 'Scripts gather dust in Drive', body: 'The official playbook sits unread while reps wing every call.', icon: FileX, iso: 'layers' },
      { metric: 'Guess', title: 'Objection handling is guesswork', body: 'Nobody knows which response actually works until the deal is lost.', icon: HelpCircle, iso: 'orbit' },
    ],
  },
  {
    key: 'managers',
    label: 'Managers',
    icon: UserCheck,
    items: [
      { metric: '1:12', title: 'Coaching doesn’t scale', body: 'One manager, a dozen seats. You coach who you can see, not who needs it most.', icon: UsersRound, iso: 'nodes' },
      { metric: 'None', title: 'No shared scorecard', body: 'Admins can’t tell who’s ready to carry a quota. Gut feel replaces evidence.', icon: ClipboardX, iso: 'shield' },
      { metric: 'Unread', title: 'Playbooks die in Drive', body: 'The official deck sits unread while new hires copy the nearest peer.', icon: FileX, iso: 'layers' },
      { metric: 'Late', title: 'Forecasts lie until quarter end', body: 'Skill gaps hide in the pipeline until you can’t hire your way out of it.', icon: LineChart, iso: 'pulse' },
      { metric: 'Invisible', title: 'Quiet reps never get seen', body: 'The ones who need coaching most rarely raise their hand for it.', icon: EyeOff, iso: 'orbit' },
      { metric: 'Gone', title: 'Institutional knowledge walks out', body: 'When your best coach leaves, their method leaves with them.', icon: DoorOpen, iso: 'cylinder' },
    ],
  },
  {
    key: 'owners',
    label: 'Owners',
    icon: DollarSign,
    items: [
      { metric: '41%', title: 'Churn resets the clock', body: 'Teams lose nearly half the floor every year, and ramp starts over.', icon: DollarSign, iso: 'orbit' },
      { metric: '84%', title: 'Revenue leaks quietly', body: 'Missed quota shows up on the forecast long after the call went cold.', icon: TrendingDown, iso: 'pulse' },
      { metric: 'Gone', title: 'Tribal knowledge walks out', body: 'When a top rep leaves, the talk track that worked leaves with them.', icon: DoorOpen, iso: 'layers' },
      { metric: '3.1mo', title: 'New seats cost months before they pay back', body: 'Every hire is a bet that takes a quarter to know if it paid off.', icon: Hourglass, iso: 'cylinder' },
      { metric: '$157K', title: 'One seat costs more to replace than to keep', body: 'Sourcing, ramp, and lost pipeline add up fast across a full cycle.', icon: UserMinus, iso: 'shield' },
      { metric: 'Delayed', title: 'Owners see the damage last', body: 'Ramp, churn, and missed number show up on the P&L a quarter late.', icon: EyeOff, iso: 'nodes' },
    ],
  },
]

const EASE = [0.22, 1, 0.36, 1] as const

/**
 * Sticky scroll-driven 01–06 split (matches Dribbble 6.5s – 8.5s):
 * scrolling down through the numbered rows highlights each row as it enters the center band,
 * while the right-hand white glass card stays sticky and morphs between soft 3D isometric illustrations.
 */
export function Features({
  scrollRootRef: _scrollRootRef,
}: {
  scrollRootRef?: RefObject<HTMLElement | null>
}) {
  const reduceMotion = useReducedMotion() ?? false
  const uid = useId()
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])

  const [tabIndex, setTabIndex] = useState(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  const tab = TABS[tabIndex]!
  const items = tab.items
  const active = items[activeIndex] ?? items[0]!
  const ActiveIcon = active.icon

  // Seamless auto-advance across 01–06 and then automatically into the next role tab (Reps → Managers → Owners → Reps).
  // Resets whenever the user manually selects a row or tab, and pauses on hover/focus or reduced motion.
  useEffect(() => {
    if (reduceMotion || paused) return
    const id = window.setTimeout(() => {
      if (activeIndex < items.length - 1) {
        setActiveIndex(activeIndex + 1)
      } else {
        setTabIndex((prev) => (prev + 1) % TABS.length)
        setActiveIndex(0)
      }
    }, 3400)
    return () => window.clearTimeout(id)
  }, [activeIndex, items.length, paused, reduceMotion, tabIndex])

  const selectItem = useCallback(
    (next: number) => {
      if (next >= items.length) {
        setTabIndex((prev) => (prev + 1) % TABS.length)
        setActiveIndex(0)
        return
      }
      if (next < 0) {
        const prevTab = (tabIndex - 1 + TABS.length) % TABS.length
        setTabIndex(prevTab)
        setActiveIndex(TABS[prevTab]!.items.length - 1)
        return
      }
      setActiveIndex(next)
    },
    [items.length, tabIndex],
  )

  const switchTab = (i: number) => {
    setTabIndex(i)
    setActiveIndex(0)
  }

  const onListKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const last = items.length - 1
    let next: number | null = null
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault()
      next = activeIndex >= last ? 0 : activeIndex + 1
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault()
      next = activeIndex <= 0 ? last : activeIndex - 1
    } else if (e.key === 'Home') {
      e.preventDefault()
      next = 0
    } else if (e.key === 'End') {
      e.preventDefault()
      next = last
    }
    if (next != null) {
      selectItem(next)
      rowRefs.current[next]?.focus()
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-12">
      {/* Clean white pill role switcher */}
      <div
        role="tablist"
        aria-label="Who feels this"
        className="flex shrink-0 items-center gap-1 rounded-full border border-black/[0.06] bg-white p-1 shadow-[0_8px_24px_-12px_rgba(34,70,212,0.14)]"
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
              onClick={() => switchTab(i)}
              className={cn(
                'relative isolate flex items-center gap-1.5 rounded-full px-5 py-2 text-[0.84rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F9EE4]/40',
                selected ? 'text-white' : 'text-[#5F6063] hover:text-[#020202]',
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="problem-tab-pill"
                  className="absolute inset-0 -z-10 rounded-full bg-[linear-gradient(180deg,#6EA8FE_0%,#4F9EE4_100%)] shadow-[0_8px_18px_-6px_rgba(79,158,228,0.6)]"
                  transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 32 }}
                />
              ) : null}
              <TabIcon className="relative z-10 size-4" aria-hidden />
              <span className="relative z-10">{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* Balanced 01–06 split: all 6 rows fit cleanly beside the isometric showcase card */}
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-14"
      >
        <div
          role="tablist"
          aria-label={`${tab.label} problems`}
          aria-orientation="vertical"
          onKeyDown={onListKeyDown}
          className="flex flex-col"
        >
          {items.map((item, i) => {
            const selected = i === activeIndex
            return (
              <button
                key={item.title}
                ref={(el) => {
                  rowRefs.current[i] = el
                }}
                data-row-index={i}
                type="button"
                role="tab"
                id={`${uid}-row-${i}`}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectItem(i)}
                className={cn(
                  'group relative flex w-full items-start gap-4 border-b border-black/[0.06] py-3.5 text-left transition-all duration-300 last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F9EE4]/40 lg:py-4',
                  selected
                    ? 'opacity-100'
                    : 'opacity-45 hover:opacity-80',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 shrink-0 font-mono text-[0.8rem] font-medium tabular-nums transition-colors',
                    selected ? 'text-[#4F9EE4]' : 'text-[#A2A2A8]',
                  )}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-[1.02rem] font-medium tracking-[-0.02em] text-[#020202]">
                      {item.title}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[0.74rem] font-medium tabular-nums transition-colors',
                        selected
                          ? 'bg-[#EEF5FF] text-[#2246D4]'
                          : 'text-[#8E8F98]',
                      )}
                    >
                      {item.metric}
                    </span>
                  </span>
                  <AnimatePresence initial={false}>
                    {selected ? (
                      <motion.span
                        key="body"
                        initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.24, ease: EASE }}
                        className="mt-1.5 block overflow-hidden text-[0.86rem] leading-relaxed text-[#5F6063]"
                      >
                        {item.body}
                      </motion.span>
                    ) : null}
                  </AnimatePresence>
                </span>
              </button>
            )
          })}
        </div>

        {/* Right-hand soft-3D isometric showcase card */}
        <div className="w-full lg:sticky lg:top-28">
          <AnimatePresence mode="wait" initial={false}>
            <motion.article
              key={`${tab.key}-${active.title}`}
              initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -14, scale: 0.98 }}
              transition={{ duration: 0.38, ease: EASE }}
              aria-live="polite"
              className="relative flex min-h-[420px] w-full flex-col justify-between overflow-hidden rounded-[28px] border border-black/[0.055] bg-white p-7 shadow-[0_26px_64px_-28px_rgba(34,70,212,0.14)] sm:p-9"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-10 items-center justify-center rounded-2xl bg-[#F2F7FF] text-[#4F9EE4]">
                    <ActiveIcon className="size-4" strokeWidth={2} aria-hidden />
                  </span>
                  <span className="rounded-full bg-[#D8F79A]/75 px-3 py-0.5 text-[0.72rem] font-medium text-[#1A260D]">
                    {tab.label} · {String(activeIndex + 1).padStart(2, '0')}
                  </span>
                </div>
                <span className="font-display text-[clamp(1.85rem,3.6vw,2.6rem)] font-medium leading-none tracking-[-0.03em] tabular-nums text-[#020202]">
                  {active.metric}
                </span>
              </div>

              {/* Bespoke soft 3D isometric illustration */}
              <div className="my-4 flex min-h-[210px] items-center justify-center">
                <IsometricSceneIllustration variant={active.iso} />
              </div>

              <div className="flex items-end justify-between gap-4 border-t border-black/[0.05] pt-5">
                <div className="min-w-0">
                  <h3 className="font-display text-[1.2rem] font-medium leading-snug tracking-[-0.02em] text-[#020202]">
                    {active.title}
                  </h3>
                  <p className="mt-1 max-w-[38ch] text-[0.86rem] leading-relaxed text-[#5F6063]">
                    {active.body}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => selectItem(activeIndex - 1)}
                    aria-label="Previous problem"
                    className="flex size-9 items-center justify-center rounded-full border border-black/[0.07] bg-[#F6F7FA] text-[#5F6063] transition-colors hover:border-[#4F9EE4]/40 hover:bg-white hover:text-[#020202]"
                  >
                    <ChevronLeft className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => selectItem(activeIndex + 1)}
                    aria-label="Next problem"
                    className="flex size-9 items-center justify-center rounded-full border border-black/[0.07] bg-[#F6F7FA] text-[#5F6063] transition-colors hover:border-[#4F9EE4]/40 hover:bg-white hover:text-[#020202]"
                  >
                    <ChevronRight className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
              {/* Auto-advance progress bar along bottom edge */}
              {!reduceMotion && !paused ? (
                <motion.span
                  key={`bar-${tab.key}-${activeIndex}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 3.4, ease: 'linear' }}
                  style={{ transformOrigin: 'left' }}
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-[linear-gradient(90deg,#4F9EE4_0%,#9BE04D_100%)]"
                  aria-hidden
                />
              ) : null}
            </motion.article>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

export default Features
