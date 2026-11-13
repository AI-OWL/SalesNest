'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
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
import {
  LANDING_STORY_EVENT,
  type LandingStoryEventDetail,
} from '@/hooks/useLandingSectionSnap'
import { ProblemCartoon, type ProblemScene } from '@/components/ui/problemCartoon'

/** Saturated soft fills — readable color without washed-out pastels. */
type Hue = 'sky' | 'violet' | 'mint' | 'rose' | 'amber' | 'cyan'

const HUE: Record<
  Hue,
  { wash: string; ink: string; chip: string; rail: string; glow: string }
> = {
  sky: {
    wash: 'bg-[#d6e6ff]',
    ink: 'text-[#1d5fd0]',
    chip: 'bg-[#2f6fe0] text-white',
    rail: 'bg-[#2f6fe0]',
    glow: 'shadow-[0_20px_44px_-22px_rgba(47,111,224,0.55)]',
  },
  violet: {
    wash: 'bg-[#ddd4ff]',
    ink: 'text-[#5846d6]',
    chip: 'bg-[#6b5ce7] text-white',
    rail: 'bg-[#6b5ce7]',
    glow: 'shadow-[0_20px_44px_-22px_rgba(107,92,231,0.5)]',
  },
  mint: {
    wash: 'bg-[#c8f0df]',
    ink: 'text-[#0b7a5c]',
    chip: 'bg-[#0f8a6a] text-white',
    rail: 'bg-[#0f8a6a]',
    glow: 'shadow-[0_20px_44px_-22px_rgba(15,138,106,0.48)]',
  },
  rose: {
    wash: 'bg-[#f9cfdc]',
    ink: 'text-[#b0284a]',
    chip: 'bg-[#d63b63] text-white',
    rail: 'bg-[#d63b63]',
    glow: 'shadow-[0_20px_44px_-22px_rgba(214,59,99,0.48)]',
  },
  amber: {
    wash: 'bg-[#ffe2b0]',
    ink: 'text-[#b56a08]',
    chip: 'bg-[#e08a12] text-white',
    rail: 'bg-[#e08a12]',
    glow: 'shadow-[0_20px_44px_-22px_rgba(224,138,18,0.48)]',
  },
  cyan: {
    wash: 'bg-[#c5eef7]',
    ink: 'text-[#087a94]',
    chip: 'bg-[#0b8eab] text-white',
    rail: 'bg-[#0b8eab]',
    glow: 'shadow-[0_20px_44px_-22px_rgba(11,142,171,0.48)]',
  },
}

type Problem = {
  metric: string
  title: string
  body: string
  icon: LucideIcon
  hue: Hue
  /** Simple flat vignette matched to the title. */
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
      { metric: '4×', title: 'Every rep sells differently', body: 'Same company, four talk tracks. New hires just copy whoever is loudest.', icon: Shuffle, hue: 'sky', scene: 'diverge' },
      { metric: 'Late', title: 'Weak spots surface too late', body: 'Discovery gaps stay hidden until the deal is already going cold.', icon: Clock, hue: 'rose', scene: 'late' },
      { metric: 'Live', title: 'Reps practice on real buyers', body: 'Hard objections get tried for the first time on an actual prospect.', icon: AlertTriangle, hue: 'violet', scene: 'live' },
      { metric: '3.2mo', title: 'Ramp eats three months of salary', body: 'New hires take over three months before they carry real pipeline.', icon: Hourglass, hue: 'amber', scene: 'ramp' },
      { metric: 'Unused', title: 'Scripts gather dust in Drive', body: 'The official playbook sits unread while reps wing every call.', icon: FileX, hue: 'cyan', scene: 'dust' },
      { metric: 'Guess', title: 'Objection handling is guesswork', body: 'Nobody knows which response actually works until the deal is lost.', icon: HelpCircle, hue: 'mint', scene: 'guess' },
    ],
  },
  {
    key: 'managers',
    label: 'Managers',
    icon: UserCheck,
    items: [
      { metric: '1:12', title: 'Coaching doesn’t scale', body: 'One manager, a dozen seats. You coach who you can see, not who needs it most.', icon: UsersRound, hue: 'sky', scene: 'scale' },
      { metric: 'None', title: 'No shared scorecard', body: 'Admins can’t tell who’s ready to carry a quota. Gut feel replaces evidence.', icon: ClipboardX, hue: 'rose', scene: 'scorecard' },
      { metric: 'Unread', title: 'Playbooks die in Drive', body: 'The official deck sits unread while new hires copy the nearest peer.', icon: FileX, hue: 'amber', scene: 'unread' },
      { metric: 'Late', title: 'Forecasts lie until quarter end', body: 'Skill gaps hide in the pipeline until you can’t hire your way out of it.', icon: LineChart, hue: 'violet', scene: 'forecast' },
      { metric: 'Invisible', title: 'Quiet reps never get seen', body: 'The ones who need coaching most rarely raise their hand for it.', icon: EyeOff, hue: 'cyan', scene: 'quiet' },
      { metric: 'Gone', title: 'Institutional knowledge walks out', body: 'When your best coach leaves, their method leaves with them.', icon: DoorOpen, hue: 'mint', scene: 'exit' },
    ],
  },
  {
    key: 'owners',
    label: 'Owners',
    icon: DollarSign,
    items: [
      { metric: '41%', title: 'Churn resets the clock', body: 'Teams lose nearly half the floor every year, and ramp starts over.', icon: DollarSign, hue: 'rose', scene: 'churn' },
      { metric: '84%', title: 'Revenue leaks quietly', body: 'Missed quota shows up on the forecast long after the call went cold.', icon: TrendingDown, hue: 'violet', scene: 'leak' },
      { metric: 'Gone', title: 'Tribal knowledge walks out', body: 'When a top rep leaves, the talk track that worked leaves with them.', icon: DoorOpen, hue: 'sky', scene: 'exit' },
      { metric: '3.1mo', title: 'New seats cost months before they pay back', body: 'Every hire is a bet that takes a quarter to know if it paid off.', icon: Hourglass, hue: 'cyan', scene: 'ramp' },
      { metric: '$157K', title: 'One seat costs more to replace than to keep', body: 'Sourcing, ramp, and lost pipeline add up fast across a full cycle.', icon: UserMinus, hue: 'mint', scene: 'cost' },
      { metric: 'Delayed', title: 'Owners see the damage last', body: 'Ramp, churn, and missed number show up on the P&L a quarter late.', icon: EyeOff, hue: 'amber', scene: 'delayed' },
    ],
  },
]

const AUTO_MS = 5200
const EASE = [0.22, 1, 0.36, 1] as const
const SPRING = { type: 'spring' as const, stiffness: 420, damping: 30, mass: 0.85 }

const slideVariants = {
  enter: (dir: number) =>
    ({ opacity: 0, x: dir * 28, scale: 0.985, filter: 'blur(4px)' }) as const,
  center: { opacity: 1, x: 0, scale: 1, filter: 'blur(0px)' },
  exit: (dir: number) =>
    ({ opacity: 0, x: dir * -22, scale: 0.99, filter: 'blur(3px)' }) as const,
}

function SpotlightSkeleton() {
  return (
    <div
      className="grid w-full gap-3 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-center lg:gap-4"
      aria-hidden
    >
      <div className="flex max-h-[min(48vh,360px)] flex-col gap-2.5 rounded-[18px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 sm:p-5">
        <div className="flex justify-between">
          <div className="sn-skeleton-shimmer size-11 rounded-[12px]" />
          <div className="sn-skeleton-shimmer h-8 w-14 rounded-lg" />
        </div>
        <div className="sn-skeleton-shimmer h-7 w-[88%] rounded-lg" />
        <div className="sn-skeleton-shimmer h-3.5 w-full rounded-md" />
        <div className="sn-skeleton-shimmer h-3.5 w-[70%] rounded-md" />
        <div className="mt-auto sn-skeleton-shimmer h-1 w-full rounded-full" />
      </div>
      <div className="flex flex-col gap-1.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="sn-skeleton-shimmer h-10 w-full rounded-[12px]" />
        ))}
      </div>
    </div>
  )
}

export function Features() {
  const reduceMotion = useReducedMotion() ?? false
  const uid = useId()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([])
  const activeIndexRef = useRef(0)

  const [tabIndex, setTabIndex] = useState(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [direction, setDirection] = useState(0)
  const [paused, setPaused] = useState(false)
  const [epoch, setEpoch] = useState(0)
  const [ready, setReady] = useState(false)

  const tab = TABS[tabIndex]!
  const items = tab.items
  const active = items[activeIndex] ?? items[0]!
  const palette = HUE[active.hue]
  const ActiveIcon = active.icon
  activeIndexRef.current = activeIndex

  useEffect(() => {
    if (reduceMotion) {
      setReady(true)
      return
    }
    setReady(false)
    const id = window.setTimeout(() => setReady(true), 160)
    return () => window.clearTimeout(id)
  }, [tabIndex, reduceMotion])

  useEffect(() => {
    if (paused || reduceMotion || !ready || items.length <= 1) return
    const id = window.setInterval(() => {
      setDirection(1)
      setActiveIndex((i) => (i + 1) % items.length)
      setEpoch((e) => e + 1)
    }, AUTO_MS)
    return () => window.clearInterval(id)
  }, [paused, reduceMotion, ready, items.length, tabIndex, epoch, activeIndex])

  const selectItem = useCallback(
    (next: number, fromUser = false) => {
      const i = ((next % items.length) + items.length) % items.length
      setDirection(i > activeIndex || (activeIndex === items.length - 1 && i === 0) ? 1 : -1)
      setActiveIndex(i)
      setEpoch((e) => e + 1)
      if (fromUser) setPaused(true)
    },
    [activeIndex, items.length],
  )

  const switchTab = (i: number) => {
    setTabIndex(i)
    setActiveIndex(0)
    setDirection(0)
    setEpoch((e) => e + 1)
    setPaused(false)
  }

  // Wheel on this section advances stories first; only then snaps to the next screen.
  // Never use element.scrollIntoView here — it scrolls the landing root and breaks snap.
  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const onStory = (event: Event) => {
      const detail = (event as CustomEvent<LandingStoryEventDetail>).detail
      const dir = detail?.direction
      if (dir !== 1 && dir !== -1) return
      const current = activeIndexRef.current
      if (dir === 1 && current < items.length - 1) {
        event.preventDefault()
        selectItem(current + 1, true)
      } else if (dir === -1 && current > 0) {
        event.preventDefault()
        selectItem(current - 1, true)
      }
    }
    node.addEventListener(LANDING_STORY_EVENT, onStory)
    return () => node.removeEventListener(LANDING_STORY_EVENT, onStory)
  }, [items.length, selectItem])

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
      selectItem(next, true)
      rowRefs.current[next]?.focus()
    }
  }

  return (
    <div
      ref={rootRef}
      data-landing-story
      className="mx-auto flex w-full max-w-5xl flex-col items-center gap-[clamp(0.5rem,1.2vh,0.85rem)]"
    >
      <style>{`
        @keyframes sn-spotlight-progress-x {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
        @keyframes sn-spotlight-progress-y {
          from { transform: scaleY(0); }
          to { transform: scaleY(1); }
        }
      `}</style>

      <div
        role="tablist"
        aria-label="Who feels this"
        className="flex shrink-0 items-center gap-1 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] p-1 shadow-[0_1px_3px_rgba(15,23,42,0.06)]"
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
                'relative isolate flex items-center gap-1.5 rounded-full px-4 py-2 text-[0.82rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                selected
                  ? 'text-white'
                  : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]/60 hover:text-[color:var(--t1)]',
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="problem-tab-pill"
                  className="absolute inset-0 -z-10 rounded-full bg-[color:var(--blue)] shadow-[0_6px_16px_-4px_rgba(47,111,224,0.45)]"
                  transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 32 }}
                />
              ) : null}
              <TabIcon className="relative z-10 size-[0.95rem]" aria-hidden />
              <span className="relative z-10">{t.label}</span>
            </button>
          )
        })}
      </div>

      <div
        className="w-full"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false)
        }}
      >
        {!ready ? (
          <SpotlightSkeleton />
        ) : (
          <div className="grid w-full gap-3 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-center lg:gap-4">
            <div className="flex w-full items-center justify-center">
              <AnimatePresence mode="wait" custom={direction} initial={false}>
                <motion.article
                  key={`${tab.key}-${active.title}`}
                  custom={direction}
                  variants={slideVariants}
                  initial={reduceMotion ? false : 'enter'}
                  animate="center"
                  exit={reduceMotion ? undefined : 'exit'}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { duration: 0.42, ease: EASE }
                  }
                  aria-live="polite"
                  className="relative flex w-full max-h-[min(48vh,360px)] flex-col overflow-hidden rounded-[18px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4 shadow-[0_14px_36px_-24px_rgba(15,23,42,0.16)] sm:p-5"
                >
                  <motion.div
                    className="flex items-start justify-between gap-4"
                    initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: 0.04 }}
                  >
                    <span
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-[12px] shadow-sm sm:size-11',
                        palette.chip,
                      )}
                    >
                      <ActiveIcon className="size-[1.1rem]" strokeWidth={2} aria-hidden />
                    </span>
                    <motion.span
                      key={active.metric}
                      initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: 0.08 }}
                      className={cn(
                        'font-[family-name:var(--font-display)] text-[clamp(1.75rem,3.8vw,2.45rem)] font-extrabold leading-none tracking-tight tabular-nums',
                        palette.ink,
                      )}
                    >
                      {active.metric}
                    </motion.span>
                  </motion.div>

                  <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <motion.h3
                        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: 0.1 }}
                        className="font-[family-name:var(--font-display)] text-[clamp(1.1rem,2.1vw,1.45rem)] font-bold leading-[1.15] tracking-tight text-[color:var(--t1)] text-balance"
                      >
                        {active.title}
                      </motion.h3>
                      <motion.p
                        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={reduceMotion ? { duration: 0 } : { duration: 0.36, ease: EASE, delay: 0.14 }}
                        className="mt-1.5 max-w-[36ch] text-[0.85rem] leading-snug text-[color:var(--t2)] text-pretty sm:text-[0.88rem]"
                      >
                        {active.body}
                      </motion.p>
                    </div>
                    <motion.div
                      key={active.scene}
                      initial={reduceMotion ? false : { opacity: 0, scale: 0.92, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: 0.12 }}
                      className="mx-auto shrink-0 sm:mx-0"
                    >
                      <ProblemCartoon
                        scene={active.scene}
                        washClassName={palette.wash}
                        inkClassName={palette.ink}
                        className="max-w-[9.5rem] shadow-[inset_0_1px_0_rgba(255,255,255,0.55)] ring-1 ring-black/[0.04]"
                      />
                    </motion.div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-3 pt-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectItem(activeIndex - 1, true)}
                        aria-label="Previous problem"
                        className="flex size-9 items-center justify-center rounded-full border border-black/5 bg-white/80 text-[color:var(--t2)] shadow-sm transition-colors hover:bg-white hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
                      >
                        <ChevronLeft className="size-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => selectItem(activeIndex + 1, true)}
                        aria-label="Next problem"
                        className="flex size-9 items-center justify-center rounded-full border border-black/5 bg-white/80 text-[color:var(--t2)] shadow-sm transition-colors hover:bg-white hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
                      >
                        <ChevronRight className="size-4" aria-hidden />
                      </button>
                    </div>
                    <span className="text-[0.72rem] font-medium tabular-nums text-[color:var(--t3)]">
                      {activeIndex + 1} / {items.length}
                    </span>
                  </div>

                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-black/5" aria-hidden>
                    {reduceMotion ? (
                      <div className={cn('h-full w-full rounded-full', palette.rail)} />
                    ) : (
                      <div
                        key={`${epoch}-${activeIndex}`}
                        className={cn('h-full origin-left rounded-full', palette.rail)}
                        style={{
                          transformOrigin: 'left center',
                          animation: `sn-spotlight-progress-x ${AUTO_MS}ms linear forwards`,
                          animationPlayState: paused ? 'paused' : 'running',
                        }}
                      />
                    )}
                  </div>
                </motion.article>
              </AnimatePresence>
            </div>

            <div
              ref={listRef}
              role="tablist"
              aria-label={`${tab.label} problems`}
              aria-orientation="vertical"
              onKeyDown={onListKeyDown}
              className="flex max-h-[min(48vh,360px)] flex-col justify-center gap-1 overflow-y-auto overflow-x-hidden [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {items.map((item, i) => {
                const selected = i === activeIndex
                const ItemIcon = item.icon
                const itemHue = HUE[item.hue]
                return (
                  <motion.button
                    key={item.title}
                    ref={(el) => {
                      rowRefs.current[i] = el
                    }}
                    type="button"
                    role="tab"
                    id={`${uid}-row-${i}`}
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => selectItem(i, true)}
                    initial={reduceMotion ? false : { opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { ...SPRING, delay: Math.min(i * 0.04, 0.2) }
                    }
                    whileHover={reduceMotion ? undefined : { x: 2 }}
                    className={cn(
                      'relative flex w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-left transition-colors duration-200 sm:gap-3 sm:px-3 sm:py-2.5',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
                      selected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]/40',
                    )}
                  >
                    {selected ? (
                      <motion.span
                        layoutId={`problem-active-row-${tab.key}`}
                        className={cn(
                          'absolute inset-0 -z-10 rounded-[14px] border border-black/5 shadow-[0_10px_24px_-14px_rgba(15,23,42,0.3)]',
                          itemHue.wash,
                        )}
                        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }}
                      />
                    ) : null}
                    <span
                      className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-[10px] shadow-sm transition-transform',
                        itemHue.chip,
                        selected && 'scale-105',
                      )}
                    >
                      <ItemIcon className="size-3.5" strokeWidth={2.1} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block truncate text-[0.82rem] font-semibold',
                          selected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
                        )}
                      >
                        {item.title}
                      </span>
                      <span className={cn('mt-0.5 block text-[0.68rem] font-semibold tabular-nums', itemHue.ink)}>
                        {item.metric}
                      </span>
                    </span>
                    {selected && !reduceMotion ? (
                      <span className="relative h-8 w-0.5 overflow-hidden rounded-full bg-black/5" aria-hidden>
                        <span
                          key={`rail-${epoch}-${i}`}
                          className={cn('absolute inset-x-0 top-0 w-full origin-top', itemHue.rail)}
                          style={{
                            height: '100%',
                            transformOrigin: 'top center',
                            animation: `sn-spotlight-progress-y ${AUTO_MS}ms linear forwards`,
                            animationPlayState: paused ? 'paused' : 'running',
                          }}
                        />
                      </span>
                    ) : (
                      <span className="w-0.5" aria-hidden />
                    )}
                  </motion.button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Features
