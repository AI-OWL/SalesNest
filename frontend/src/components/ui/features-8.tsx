'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  Bot,
  ChevronLeft,
  ChevronRight,
  ClipboardX,
  Clock,
  Compass,
  DollarSign,
  DoorOpen,
  EyeOff,
  FileX,
  Flame,
  Gauge,
  HelpCircle,
  Hourglass,
  LineChart,
  Lock,
  Repeat,
  Shuffle,
  Target,
  Timer,
  TrendingDown,
  UserCheck,
  UserMinus,
  UsersRound,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { FlipCard, FlipCardBack, FlipCardFront } from '@/components/animata/card/flip-card'

type Tone = 'amber' | 'blue' | 'rose' | 'slate'

/** Flat, calm pastel per tone — color comes from the fill itself, not borders or glows. */
const TONE: Record<Tone, { bg: string; icon: string; text: string; hint: string }> = {
  amber: {
    bg: 'bg-[#fdecd3]',
    icon: 'bg-white/60 text-[#b4650d]',
    text: 'text-[#b4650d]',
    hint: 'text-[#b4650d]/60',
  },
  blue: {
    bg: 'bg-[#dde9ff]',
    icon: 'bg-white/60 text-[#2659c4]',
    text: 'text-[#2659c4]',
    hint: 'text-[#2659c4]/60',
  },
  rose: {
    bg: 'bg-[#fbe1e7]',
    icon: 'bg-white/60 text-[#b32f49]',
    text: 'text-[#b32f49]',
    hint: 'text-[#b32f49]/60',
  },
  slate: {
    bg: 'bg-[#e7ecf2]',
    icon: 'bg-white/60 text-slate-600',
    text: 'text-slate-600',
    hint: 'text-slate-500/70',
  },
}

type Problem = {
  metric: string
  title: string
  body: string
  icon: LucideIcon
  tone: Tone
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
      { metric: '4×', title: 'Every rep sells differently', body: 'Same company, four talk tracks. New hires just copy whoever is loudest.', icon: Shuffle, tone: 'amber' },
      { metric: 'Late', title: 'Weak spots surface too late', body: 'Discovery gaps stay hidden until the deal is already going cold.', icon: Clock, tone: 'rose' },
      { metric: 'Live', title: 'Reps practice on real buyers', body: 'Hard objections get tried for the first time on an actual prospect.', icon: AlertTriangle, tone: 'rose' },
      { metric: '3.2mo', title: 'Ramp eats three months of salary', body: 'New hires take over three months before they carry real pipeline.', icon: Hourglass, tone: 'amber' },
      { metric: 'Unused', title: 'Scripts gather dust in Drive', body: 'The official playbook sits unread while reps wing every call.', icon: FileX, tone: 'slate' },
      { metric: 'Guess', title: 'Objection handling is guesswork', body: 'Nobody knows which response actually works until the deal is lost.', icon: HelpCircle, tone: 'amber' },
      { metric: 'Freeze', title: 'Confidence drops under pressure', body: 'Reps who sound sharp in practice go quiet on a real, hard call.', icon: Gauge, tone: 'amber' },
      { metric: '27%', title: 'Reps quit before they ramp', body: 'New hires leave in the first 90 days, before the investment pays back.', icon: UserMinus, tone: 'rose' },
      { metric: 'Higher bar', title: 'Buyers expect more than a pitch', body: 'Prospects arrive having done their research and expect a consultative seller.', icon: Target, tone: 'blue' },
      { metric: 'Repeat', title: 'Every deal reinvents the wheel', body: 'No one captures what worked, so the next rep starts from zero.', icon: Repeat, tone: 'slate' },
      { metric: 'Shift', title: 'AI changed what buyers already know', body: 'Prospects show up with answers reps used to lead with.', icon: Zap, tone: 'blue' },
      { metric: 'None', title: 'No proof anyone practiced', body: 'Training happens in theory. There is no record it happened at all.', icon: UserCheck, tone: 'slate' },
    ],
  },
  {
    key: 'managers',
    label: 'Managers',
    icon: UserCheck,
    items: [
      { metric: '1:12', title: 'Coaching doesn’t scale', body: 'One manager, a dozen seats. You coach who you can see, not who needs it most.', icon: UsersRound, tone: 'blue' },
      { metric: 'None', title: 'No shared scorecard', body: 'Admins can’t tell who’s ready to carry a quota. Gut feel replaces evidence.', icon: ClipboardX, tone: 'rose' },
      { metric: 'Unread', title: 'Playbooks die in Drive', body: 'The official deck sits unread while new hires copy the nearest peer.', icon: FileX, tone: 'slate' },
      { metric: 'Late', title: 'Forecasts lie until quarter end', body: 'Skill gaps hide in the pipeline until you can’t hire your way out of it.', icon: LineChart, tone: 'amber' },
      { metric: 'Undefined', title: 'No standard for what great looks like', body: 'Every manager coaches to a different bar, so reps get mixed signals.', icon: Compass, tone: 'amber' },
      { metric: '1 hr/wk', title: 'Live ride alongs don’t scale', body: 'You can sit in on one call a week. The other eleven go unheard.', icon: Timer, tone: 'amber' },
      { metric: 'Invisible', title: 'Quiet reps never get seen', body: 'The ones who need coaching most rarely raise their hand for it.', icon: EyeOff, tone: 'slate' },
      { metric: 'Gone', title: 'Institutional knowledge walks out', body: 'When your best coach leaves, their method leaves with them.', icon: DoorOpen, tone: 'rose' },
      { metric: 'Shallow', title: 'AI notes summarize, they don’t teach', body: 'A transcript tells you what was said. It doesn’t build the skill.', icon: Bot, tone: 'amber' },
      { metric: 'Rising', title: 'Burnout hits your best coaches first', body: 'The managers covering the most ground wear out fastest.', icon: Flame, tone: 'rose' },
      { metric: 'Guess', title: 'Feedback is a hunch, not a score', body: 'Without a rubric, "good call" means something different every time.', icon: HelpCircle, tone: 'amber' },
      { metric: 'Siloed', title: 'Best practice lives in one person’s head', body: 'The top performer’s method never becomes the team’s method.', icon: Lock, tone: 'slate' },
    ],
  },
  {
    key: 'owners',
    label: 'Owners',
    icon: DollarSign,
    items: [
      { metric: '41%', title: 'Churn resets the clock', body: 'Teams lose nearly half the floor every year, and ramp starts over.', icon: DollarSign, tone: 'rose' },
      { metric: '84%', title: 'Revenue leaks quietly', body: 'Missed quota shows up on the forecast long after the call went cold.', icon: TrendingDown, tone: 'amber' },
      { metric: 'Gone', title: 'Tribal knowledge walks out', body: 'When a top rep leaves, the talk track that worked leaves with them.', icon: DoorOpen, tone: 'amber' },
      { metric: '3.1mo', title: 'New seats cost months before they pay back', body: 'Every hire is a bet that takes a quarter to know if it paid off.', icon: Hourglass, tone: 'slate' },
      { metric: 'Hidden', title: 'Pipeline pays the training tuition', body: 'Reps learn on live revenue, so coaching costs show up as lost deals.', icon: LineChart, tone: 'blue' },
      { metric: '$157K', title: 'One seat costs more to replace than to keep', body: 'Sourcing, ramp, and lost pipeline add up fast across a full cycle.', icon: UserMinus, tone: 'rose' },
      { metric: 'Blind', title: 'Risk hides in untracked calls', body: 'Nobody reviews most calls, so you find out about a problem too late.', icon: AlertTriangle, tone: 'rose' },
      { metric: 'Compounds', title: 'Quota misses compound every quarter', body: 'A bad quarter without a fix quietly becomes a bad year.', icon: TrendingDown, tone: 'amber' },
      { metric: 'Flat', title: 'Headcount grows faster than skill', body: 'More seats don’t fix the floor if the floor was never trained well.', icon: Gauge, tone: 'amber' },
      { metric: 'Behind', title: 'Competitors are moving faster with AI', body: 'Teams practicing with AI coaching ramp new reps in weeks, not months.', icon: Zap, tone: 'blue' },
      { metric: 'Dark', title: 'No visibility into what is actually said', body: 'Reviews rely on memory and secondhand summaries, not the real call.', icon: Lock, tone: 'slate' },
      { metric: 'Delayed', title: 'Owners see the damage last', body: 'Ramp, churn, and missed number show up on the P&L a quarter late.', icon: EyeOff, tone: 'rose' },
    ],
  },
]

const PAGE_SIZE = 6
const AUTO_MS = 5000

function PainPointCard({ item, index }: { item: Problem; index: number }) {
  const reduceMotion = useReducedMotion()
  const [pinned, setPinned] = useState(false)
  const tone = TONE[item.tone]
  const Icon = item.icon

  if (reduceMotion) {
    return (
      <article className={cn('flex h-full flex-col gap-3 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]', tone.bg)}>
        <div className="flex items-start justify-between gap-2">
          <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', tone.icon)}>
            <Icon className="size-[1.2rem]" strokeWidth={2} />
          </span>
          <span className={cn('font-[family-name:var(--font-display)] text-[1.3rem] font-extrabold leading-none tracking-tight', tone.text)}>
            {item.metric}
          </span>
        </div>
        <h3 className="text-[0.95rem] font-semibold leading-snug text-slate-900">{item.title}</h3>
        <p className="text-[0.82rem] leading-relaxed text-slate-700/80">{item.body}</p>
      </article>
    )
  }

  return (
    <FlipCard
      rotate="y"
      flipped={pinned}
      role="button"
      tabIndex={0}
      aria-pressed={pinned}
      aria-label={`${item.title}. Press to see why this hurts.`}
      onClick={() => setPinned((p) => !p)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          setPinned((p) => !p)
        }
      }}
      className="h-full w-full cursor-pointer outline-none transition-transform duration-200 hover:-translate-y-1"
    >
      <FlipCardFront
        className={cn(
          'flex flex-col gap-3 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow duration-200 group-hover/card:shadow-[0_14px_30px_-14px_rgba(15,23,42,0.25)] focus-visible:ring-2 focus-visible:ring-[#2f6fe0]/50',
          tone.bg,
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <motion.span
            aria-hidden
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', delay: index * 0.15 }}
            className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', tone.icon)}
          >
            <Icon className="size-[1.2rem]" strokeWidth={2} />
          </motion.span>
          <span className={cn('font-[family-name:var(--font-display)] text-[1.3rem] font-extrabold leading-none tracking-tight', tone.text)}>
            {item.metric}
          </span>
        </div>
        <h3 className="text-[0.95rem] font-semibold leading-snug text-slate-900">{item.title}</h3>
        <span className={cn('mt-auto flex items-center gap-1 text-[0.72rem] font-medium', tone.hint)}>
          Why it hurts
          <ChevronRight className="size-3" aria-hidden />
        </span>
      </FlipCardFront>
      <FlipCardBack className={cn('flex flex-col gap-2.5 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]', tone.bg)}>
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', tone.icon)}>
          <Icon className="size-[1rem]" strokeWidth={2} />
        </span>
        <h3 className="text-[0.92rem] font-semibold leading-snug text-slate-900">{item.title}</h3>
        <p className="text-[0.84rem] leading-relaxed text-slate-700/80">{item.body}</p>
      </FlipCardBack>
    </FlipCard>
  )
}

export function Features() {
  const reduceMotion = useReducedMotion()
  const [tabIndex, setTabIndex] = useState(0)
  const [page, setPage] = useState(0)
  const [direction, setDirection] = useState(0)
  const [paused, setPaused] = useState(false)

  const tab = TABS[tabIndex]!
  const pageCount = Math.ceil(tab.items.length / PAGE_SIZE)
  const items = tab.items.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)

  useEffect(() => {
    if (paused || reduceMotion || pageCount <= 1) return
    const id = window.setInterval(() => {
      setDirection(1)
      setPage((p) => (p + 1) % pageCount)
    }, AUTO_MS)
    return () => window.clearInterval(id)
  }, [paused, reduceMotion, pageCount, tabIndex])

  const switchTab = (i: number) => {
    setTabIndex(i)
    setPage(0)
    setDirection(0)
  }

  const goTo = (next: number) => {
    const i = ((next % pageCount) + pageCount) % pageCount
    setDirection(i > page || (page === pageCount - 1 && i === 0) ? 1 : -1)
    setPage(i)
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-5">
      <div role="tablist" aria-label="Who feels this" className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
        {TABS.map((t, i) => {
          const active = i === tabIndex
          const TabIcon = t.icon
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(i)}
              className={cn(
                'relative isolate flex items-center gap-1.5 rounded-full px-4 py-2 text-[0.82rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f6fe0]/40',
                active ? 'text-white' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
              )}
            >
              {active ? (
                <motion.span
                  layoutId="problem-tab-pill"
                  className="absolute inset-0 -z-10 rounded-full bg-[#2f6fe0] shadow-[0_6px_16px_-4px_rgba(47,111,224,0.5)]"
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
        className="relative w-full"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
      >
        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.div
            key={`${tab.key}-${page}`}
            custom={direction}
            initial={reduceMotion ? false : { opacity: 0, x: direction * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: direction * -28 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
          >
            {items.map((item, idx) => (
              <motion.div
                key={item.title}
                initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 30, delay: reduceMotion ? 0 : idx * 0.04 }}
                className="h-[12.5rem] sm:h-[13rem]"
              >
                <PainPointCard item={item} index={idx} />
              </motion.div>
            ))}
          </motion.div>
        </AnimatePresence>

        {pageCount > 1 ? (
          <>
            <button
              type="button"
              onClick={() => goTo(page - 1)}
              aria-label="Previous pain points"
              className="absolute -left-4 top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-[0_2px_10px_rgba(0,0,0,0.1)] transition-colors hover:bg-slate-50 hover:text-slate-900 lg:-left-12 lg:flex"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => goTo(page + 1)}
              aria-label="Next pain points"
              className="absolute -right-4 top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-[0_2px_10px_rgba(0,0,0,0.1)] transition-colors hover:bg-slate-50 hover:text-slate-900 lg:-right-12 lg:flex"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      {pageCount > 1 ? (
        <div className="flex items-center gap-3">
          <div role="tablist" aria-label="Pain point pages" className="flex items-center gap-2">
            {Array.from({ length: pageCount }).map((_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={i === page}
                aria-label={`Show page ${i + 1}`}
                onClick={() => goTo(i)}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  i === page ? 'w-6 bg-[#2f6fe0]' : 'w-1.5 bg-slate-300 hover:bg-slate-400',
                )}
              />
            ))}
          </div>
          <span className="text-[0.72rem] font-medium tabular-nums text-slate-400">
            {page + 1} / {pageCount}
          </span>
        </div>
      ) : null}
    </div>
  )
}

export default Features
