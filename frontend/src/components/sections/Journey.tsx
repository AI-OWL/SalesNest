'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  AudioLines,
  BookOpenCheck,
  Bot,
  BrainCircuit,
  Check,
  LineChart,
  MessageSquareQuote,
  Mic2,
  Package,
  ShieldCheck,
  Target,
  TrendingUp,
  UserRound,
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
  next: { title: string; caption: string }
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
        <p className="font-[family-name:var(--font-display)] text-[clamp(1.1rem,1.9vw,1.5rem)] italic leading-snug text-slate-500">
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

function NewWayCard({ step, index }: { step: JourneyStep; index: number }) {
  const Icon = step.icon
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#4f8ef7]/20 bg-white shadow-[0_24px_56px_-28px_rgba(79,142,247,0.45),0_16px_40px_-24px_rgba(15,23,42,0.16)]">
      <div className="flex items-center gap-1.5 border-b border-slate-900/[0.06] bg-white px-4 py-2.5">
        <span className="size-2 rounded-full bg-slate-300" aria-hidden />
        <span className="size-2 rounded-full bg-slate-300" aria-hidden />
        <span className="size-2 rounded-full bg-slate-300" aria-hidden />
        <span className="ml-2 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-[#3b82f6]">
          SalesNest · {step.word}
        </span>
        <span className="ml-auto font-mono text-[0.62rem] font-semibold tabular-nums text-slate-400">
          {String(index + 1).padStart(2, '0')}/{String(STEPS.length).padStart(2, '0')}
        </span>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col gap-3.5 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#4f8ef7] to-[#6366f1] text-white shadow-[0_10px_22px_-10px_rgba(79,142,247,0.8)]">
            <Icon className="size-[1.1rem]" strokeWidth={2} aria-hidden />
          </span>
          <h3 className="font-[family-name:var(--font-display)] text-[clamp(1.05rem,1.7vw,1.3rem)] font-bold leading-tight tracking-tight text-slate-900">
            {step.next.title}
          </h3>
        </div>

        <div className="min-h-0 flex-1" aria-hidden>
          <NewWayVisual word={step.word} />
        </div>
      </div>
    </div>
  )
}

const PANEL = 'rounded-xl bg-white/90 ring-1 ring-slate-900/[0.05] shadow-[0_6px_18px_-12px_rgba(15,23,42,0.25)]'
const AVATAR_TONES = [
  'from-sky-400 to-[#4f8ef7]',
  'from-indigo-400 to-violet-500',
  'from-emerald-400 to-teal-500',
  'from-amber-400 to-orange-500',
  'from-rose-400 to-pink-500',
]

function rise(i: number) {
  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.45, delay: 0.15 + i * 0.07, ease: EASE },
  }
}

function Avatar({ label, tone, className }: { label: string; tone: number; className?: string }) {
  return (
    <span
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[0.55rem] font-bold text-white ring-2 ring-white',
        AVATAR_TONES[tone % AVATAR_TONES.length],
        className,
      )}
    >
      {label}
    </span>
  )
}

function Bar({
  value,
  delay,
  tone = 'from-[#4f8ef7] to-[#6366f1]',
  className,
}: {
  value: number
  delay: number
  tone?: string
  className?: string
}) {
  return (
    <div className={cn('h-1.5 shrink-0 overflow-hidden rounded-full bg-slate-900/[0.06]', className)}>
      <motion.div
        className={cn('h-full rounded-full bg-gradient-to-r', tone)}
        initial={{ width: 0 }}
        animate={{ width: `${value * 100}%` }}
        transition={{ duration: 0.9, delay, ease: EASE }}
      />
    </div>
  )
}

function CaptureVisual() {
  const sources: { icon: LucideIcon; label: string }[] = [
    { icon: Package, label: 'Products' },
    { icon: UserRound, label: 'Personas' },
    { icon: MessageSquareQuote, label: 'Talk tracks' },
    { icon: AudioLines, label: 'Call recordings' },
  ]
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-2">
        {sources.map(({ icon: SourceIcon, label }, i) => (
          <motion.div key={label} {...rise(i)} className={cn(PANEL, 'flex items-center gap-2 px-2.5 py-2')}>
            <SourceIcon className="size-3.5 shrink-0 text-[#3b82f6]" strokeWidth={2} />
            <span className="truncate text-[0.72rem] font-medium text-slate-700">{label}</span>
            <span className="ml-auto size-1.5 shrink-0 rounded-full bg-emerald-500" />
          </motion.div>
        ))}
      </div>
      <svg viewBox="0 0 200 40" preserveAspectRatio="none" className="-my-2.5 min-h-6 w-full flex-1">
        {[25, 75, 125, 175].map((x, i) => (
          <motion.path
            key={x}
            d={`M${x} 0 C ${x} 22, 100 18, 100 40`}
            fill="none"
            stroke="#4f8ef7"
            strokeOpacity="0.45"
            strokeWidth="1.5"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.35 + i * 0.06, ease: EASE }}
          />
        ))}
      </svg>
      <motion.div
        {...rise(4)}
        className="relative flex items-center gap-2.5 overflow-hidden rounded-xl bg-gradient-to-r from-[#4f8ef7] to-[#6366f1] px-3 py-2.5 text-white shadow-[0_12px_26px_-14px_rgba(79,142,247,0.9)]"
      >
        <BrainCircuit className="size-4 shrink-0" strokeWidth={2} />
        <div className="min-w-0">
          <p className="text-[0.74rem] font-semibold leading-tight">Company playbook</p>
          <p className="text-[0.62rem] text-white/75">4 sources synced · updated today</p>
        </div>
        <span className="relative ml-auto flex size-2">
          <span className="absolute inset-0 animate-ping rounded-full bg-white/70" />
          <span className="relative size-2 rounded-full bg-white" />
        </span>
      </motion.div>
    </div>
  )
}

function TrainVisual() {
  const modules = [
    { title: 'Discovery basics', tag: 'New hire', value: 0.82 },
    { title: 'Pricing objections', tag: 'Tenured', value: 0.56 },
    { title: 'Q4 product launch', tag: 'All reps', value: 0.3 },
  ]
  return (
    <div className="flex h-full flex-col gap-2">
      {modules.map((m, i) => (
        <motion.div key={m.title} {...rise(i)} className={cn(PANEL, 'flex flex-col gap-1.5 px-3 py-2')}>
          <div className="flex items-center gap-2">
            <span className="flex size-5 items-center justify-center rounded-md bg-[#eff6ff] font-mono text-[0.58rem] font-bold text-[#2563eb]">
              {i + 1}
            </span>
            <span className="truncate text-[0.74rem] font-semibold text-slate-800">{m.title}</span>
            <span className="ml-auto shrink-0 rounded-full bg-[#eef2ff] px-2 py-0.5 text-[0.58rem] font-semibold text-indigo-600">
              {m.tag}
            </span>
          </div>
          <Bar value={m.value} delay={0.3 + i * 0.08} className="w-full" />
        </motion.div>
      ))}
      <motion.div {...rise(3)} className="mt-auto px-1 text-[0.62rem] font-medium text-slate-500">
        Hatch drafted these from your playbook and 12 calls
      </motion.div>
    </div>
  )
}

const WAVE = [0.4, 0.7, 1, 0.6, 0.85, 0.5, 0.9, 0.65, 0.35, 0.75, 1, 0.55, 0.8, 0.45, 0.7, 0.9, 0.5, 0.65, 0.4, 0.8, 0.6, 0.95, 0.5, 0.7]

function PracticeVisual() {
  return (
    <div className="flex h-full flex-col gap-2">
      <motion.div {...rise(0)} className="flex items-end gap-2">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-white ring-2 ring-white">
          <Bot className="size-3.5" strokeWidth={2} />
        </span>
        <p className={cn(PANEL, 'rounded-bl-sm px-3 py-2 text-[0.72rem] leading-snug text-slate-700')}>
          Honestly, this is more than we budgeted.
        </p>
      </motion.div>
      <motion.div {...rise(1)} className="flex items-end justify-end gap-2">
        <p className="rounded-xl rounded-br-sm bg-gradient-to-br from-[#4f8ef7] to-[#6366f1] px-3 py-2 text-[0.72rem] leading-snug text-white shadow-[0_8px_20px_-12px_rgba(79,142,247,0.9)]">
          Fair. Can I show what slow ramp costs you today?
        </p>
        <Avatar label="MR" tone={0} />
      </motion.div>
      <motion.div {...rise(2)} className="my-auto flex items-center gap-2.5 px-1">
        <span className="flex shrink-0 items-center gap-1.5 text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-rose-500">
          <span className="size-1.5 animate-pulse rounded-full bg-rose-500" />
          Live
        </span>
        <div className="flex h-8 flex-1 items-center gap-[3px]">
          {WAVE.map((h, i) => (
            <motion.span
              key={i}
              className="w-[3px] flex-1 rounded-full bg-[#4f8ef7]/60"
              initial={{ height: '20%' }}
              animate={{ height: [`${h * 40}%`, `${h * 100}%`, `${h * 55}%`] }}
              transition={{ duration: 1.2, delay: i * 0.04, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }}
            />
          ))}
        </div>
        <span className="shrink-0 font-mono text-[0.6rem] tabular-nums text-slate-400">02:14</span>
      </motion.div>
      <motion.div {...rise(3)} className={cn(PANEL, 'flex items-center gap-2.5 px-3 py-2')}>
        <div className="min-w-0">
          <p className="text-[0.72rem] font-semibold text-slate-800">Objection handled</p>
          <p className="text-[0.6rem] text-slate-500">Reframed on value before price</p>
        </div>
        <span className="ml-auto rounded-lg bg-emerald-500 px-2 py-1 font-mono text-[0.68rem] font-bold text-white">86</span>
      </motion.div>
    </div>
  )
}

function ReadinessVisual() {
  const reps = [
    { name: 'Maya R.', value: 0.88, status: 'Ready', tone: 'bg-emerald-50 text-emerald-700', bar: 'from-emerald-400 to-emerald-500' },
    { name: 'Jon K.', value: 0.64, status: 'Close', tone: 'bg-amber-50 text-amber-700', bar: 'from-amber-300 to-amber-500' },
    { name: 'Priya S.', value: 0.42, status: 'Coach', tone: 'bg-rose-50 text-rose-700', bar: 'from-rose-300 to-rose-500' },
  ]
  return (
    <div className={cn(PANEL, 'flex h-full flex-col justify-center gap-3 px-3 py-3')}>
      <div className="flex items-center justify-between border-b border-slate-900/[0.05] pb-2">
        <span className="text-[0.66rem] font-semibold uppercase tracking-[0.14em] text-slate-400">Discovery skill</span>
        <span className="text-[0.62rem] font-medium text-slate-500">East floor · this week</span>
      </div>
      {reps.map((r, i) => (
        <motion.div key={r.name} {...rise(i)} className="flex items-center gap-2.5">
          <Avatar label={r.name.slice(0, 1) + r.name.split(' ')[1]!.slice(0, 1)} tone={i + 1} />
          <span className="w-14 shrink-0 truncate text-[0.72rem] font-semibold text-slate-800">{r.name}</span>
          <Bar value={r.value} delay={0.3 + i * 0.08} tone={r.bar} className="flex-1" />
          <span className={cn('w-12 shrink-0 rounded-full py-0.5 text-center text-[0.58rem] font-semibold', r.tone)}>
            {r.status}
          </span>
        </motion.div>
      ))}
    </div>
  )
}

function CoachVisual() {
  const groups = [
    { label: 'New hires', initials: ['AL', 'BK', 'CS'] },
    { label: 'Mid-tenure', initials: ['DM', 'EP', 'FR'] },
    { label: 'Veterans', initials: ['GH', 'IJ', 'KL'] },
  ]
  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="grid grid-cols-3 gap-2">
        {groups.map((g, i) => (
          <motion.div key={g.label} {...rise(i)} className={cn(PANEL, 'flex flex-col items-center gap-1.5 px-2 py-2.5')}>
            <div className="flex -space-x-2">
              {g.initials.map((initials, j) => (
                <Avatar key={initials} label={initials} tone={i + j} />
              ))}
            </div>
            <span className="text-[0.62rem] font-semibold text-slate-600">{g.label}</span>
          </motion.div>
        ))}
      </div>
      <motion.div {...rise(3)} className="my-auto flex flex-col gap-1.5 px-1">
        <div className="flex items-center justify-between text-[0.62rem] font-medium text-slate-500">
          <span>Coached this month</span>
          <span className="font-mono font-semibold tabular-nums text-slate-700">18 / 18 reps</span>
        </div>
        <div className="flex gap-1">
          {['from-sky-400 to-[#4f8ef7]', 'from-[#4f8ef7] to-indigo-500', 'from-indigo-500 to-violet-500'].map((tone, i) => (
            <Bar key={tone} value={1} delay={0.35 + i * 0.12} tone={tone} className="flex-1" />
          ))}
        </div>
      </motion.div>
      <motion.div {...rise(4)} className={cn(PANEL, 'flex items-center gap-2.5 px-3 py-2')}>
        <span className="flex size-6 items-center justify-center rounded-full bg-[#eff6ff] text-[#2563eb]">
          <Target className="size-3.5" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <p className="text-[0.72rem] font-semibold text-slate-800">This week: discovery depth</p>
          <p className="text-[0.6rem] text-slate-500">Assigned to 5 reps across all tenures</p>
        </div>
      </motion.div>
    </div>
  )
}

function ProveVisual() {
  const line = 'M0 62 C 30 58, 50 54, 75 46 S 125 36, 150 28 S 200 14, 240 8'
  return (
    <motion.div {...rise(0)} className={cn(PANEL, 'flex h-full flex-col px-3 pb-2 pt-2.5')}>
      <div className="flex items-center gap-2">
        <span className="text-[0.72rem] font-semibold text-slate-800">Team readiness</span>
        <span className="ml-auto flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[0.6rem] font-semibold text-emerald-700">
          <TrendingUp className="size-3" strokeWidth={2.25} />
          Trending up
        </span>
      </div>
      <svg viewBox="0 0 240 72" preserveAspectRatio="none" className="mt-2 min-h-0 w-full flex-1">
        <defs>
          <linearGradient id="journey-prove-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f8ef7" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#4f8ef7" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="journey-prove-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4f8ef7" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
        </defs>
        {[18, 36, 54].map((y) => (
          <line key={y} x1="0" x2="240" y1={y} y2={y} stroke="rgba(15,23,42,0.06)" strokeDasharray="3 4" />
        ))}
        <motion.path
          d={`${line} L240 72 L0 72 Z`}
          fill="url(#journey-prove-area)"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke="url(#journey-prove-line)"
          strokeWidth="2.5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, delay: 0.2, ease: EASE }}
        />
      </svg>
      <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2 py-1 text-[0.6rem] font-medium text-amber-800">
        <span className="size-1.5 rounded-full bg-amber-500" />
        2 reps flagged before forecast call
      </div>
    </motion.div>
  )
}

function NewWayVisual({ word }: { word: string }) {
  switch (word) {
    case 'Capture':
      return <CaptureVisual />
    case 'Train':
      return <TrainVisual />
    case 'Practice':
      return <PracticeVisual />
    case 'Readiness':
      return <ReadinessVisual />
    case 'Coach':
      return <CoachVisual />
    default:
      return <ProveVisual />
  }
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
        <div className="mx-auto flex w-full max-w-[78rem] min-h-0 flex-col gap-[clamp(1rem,2.6vh,1.75rem)]">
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
            className="reveal reveal-delay-2 grid grid-cols-1 gap-4 md:grid-cols-[1fr_minmax(8rem,11rem)_1fr] md:items-stretch md:gap-[clamp(1rem,3vw,2.5rem)]"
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
              <div className="relative md:h-[clamp(15rem,47vh,27rem)]">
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
            <div className="relative hidden flex-col pt-[2.6rem] md:flex">
              <div
                className="relative h-[clamp(15rem,47vh,27rem)] overflow-hidden [--rail-item:clamp(3rem,7.5vh,4.25rem)] [mask-image:linear-gradient(to_bottom,transparent,black_22%,black_78%,transparent)]"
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
                          'font-[family-name:var(--font-display)] text-[clamp(1.6rem,2.7vw,2.4rem)] leading-none tracking-tight outline-none transition-colors duration-500 focus-visible:underline focus-visible:decoration-[#4f8ef7] focus-visible:underline-offset-8',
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
              <div className="relative md:h-[clamp(15rem,47vh,27rem)]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={`new-${index}`} className="h-full" {...cardMotion}>
                    <NewWayCard step={step} index={index} />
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
              Book a demo
              <ArrowUpRight className="ml-2 size-4" aria-hidden />
            </BookDemoButton>
          </div>
        </div>
      </motion.div>
    </section>
  )
}
