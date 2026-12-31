'use client'

import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Database,
  EyeOff,
  FileWarning,
  FileX,
  HelpCircle,
  Hourglass,
  Layers,
  MessageSquareOff,
  Mic,
  PhoneOff,
  Radio,
  ShieldCheck,
  Shuffle,
  TrendingDown,
  TrendingUp,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type RoleKey = 'reps' | 'managers' | 'owners'
type HighlightTone = 'pain' | 'outcome' | 'ready'

type CopyPart = { text: string; highlight?: boolean; strong?: boolean }

type ComparisonRow = {
  todayIcon: LucideIcon
  today: CopyPart[]
  nestIcon: LucideIcon
  nest: CopyPart[]
  nestTone?: HighlightTone
}

const ROLES: { key: RoleKey; label: string }[] = [
  { key: 'reps', label: 'Reps' },
  { key: 'managers', label: 'Managers' },
  { key: 'owners', label: 'Owners' },
]

const CONTENT: Record<RoleKey, ComparisonRow[]> = {
  reps: [
    {
      todayIcon: FileX,
      today: [{ text: 'Playbooks sit ' }, { text: 'unread in Drive', highlight: true }],
      nestIcon: BookOpen,
      nest: [
        { text: 'Hatch', strong: true },
        { text: ' turns your Company DNA into short, ' },
        { text: 'spoken lessons', highlight: true },
      ],
    },
    {
      todayIcon: PhoneOff,
      today: [{ text: 'New hires practice objections on ' }, { text: 'real buyers', highlight: true }],
      nestIcon: Mic,
      nest: [
        { text: 'Live AI voice practice pushes back ' },
        { text: 'before the real call', highlight: true },
      ],
    },
    {
      todayIcon: HelpCircle,
      today: [
        { text: 'Feedback comes ' },
        { text: 'too late', highlight: true },
        { text: ' after the deal is already lost' },
      ],
      nestIcon: CheckCircle2,
      nest: [
        { text: 'Instant score, transcript, and coaching on ' },
        { text: 'tone, pace & fillers', highlight: true },
      ],
      nestTone: 'ready',
    },
    {
      todayIcon: MessageSquareOff,
      today: [
        { text: 'Winning talk tracks stay trapped with ' },
        { text: 'top sellers', highlight: true },
      ],
      nestIcon: Users,
      nest: [
        { text: 'Share scenarios, wins, and tips inside ' },
        { text: 'The Flock', highlight: true },
      ],
    },
  ],
  managers: [
    {
      todayIcon: EyeOff,
      today: [
        { text: 'No clear view of who is ' },
        { text: 'actually ready', highlight: true },
        { text: ' for the floor' },
      ],
      nestIcon: ShieldCheck,
      nest: [
        { text: 'Spoken readiness checks prove mastery ' },
        { text: 'before dialing', highlight: true },
      ],
      nestTone: 'ready',
    },
    {
      todayIcon: Clock,
      today: [
        { text: 'Coaching hours spent ' },
        { text: 'shadowing calls', highlight: true },
        { text: ' manually' },
      ],
      nestIcon: Radio,
      nest: [
        { text: 'Real-call scoring highlights exact ' },
        { text: 'skill gaps', highlight: true },
        { text: ' automatically' },
      ],
      nestTone: 'ready',
    },
    {
      todayIcon: Shuffle,
      today: [
        { text: 'Every rep pitches pricing and objections ' },
        { text: 'differently', highlight: true },
      ],
      nestIcon: Layers,
      nest: [
        { text: 'One live playbook from your CRM and ' },
        { text: 'Company DNA', highlight: true },
      ],
    },
    {
      todayIcon: AlertTriangle,
      today: [{ text: 'Weak spots only show up in ' }, { text: 'missed quota', highlight: true }],
      nestIcon: TrendingUp,
      nest: [
        { text: 'Spot overdue drills and coach ' },
        { text: 'before the next call', highlight: true },
      ],
      nestTone: 'ready',
    },
  ],
  owners: [
    {
      todayIcon: Hourglass,
      today: [{ text: 'Ramp time drags on while new hires ' }, { text: 'learn live', highlight: true }],
      nestIcon: Zap,
      nest: [
        { text: 'Faster onboarding with ' },
        { text: 'test-out paths', highlight: true },
        { text: ' for experienced reps' },
      ],
    },
    {
      todayIcon: Building2,
      today: [
        { text: 'Hard to compare performance across ' },
        { text: 'every location', highlight: true },
      ],
      nestIcon: BarChart3,
      nest: [
        { text: 'Side-by-side readiness and practice metrics ' },
        { text: 'by store', highlight: true },
      ],
      nestTone: 'ready',
    },
    {
      todayIcon: FileWarning,
      today: [
        { text: 'Tribal knowledge walks out the door with ' },
        { text: 'rep turnover', highlight: true },
      ],
      nestIcon: Database,
      nest: [
        { text: 'Your sales process stays captured as ' },
        { text: 'Company DNA', highlight: true },
      ],
    },
    {
      todayIcon: TrendingDown,
      today: [
        { text: 'Inconsistent execution costs ' },
        { text: 'pipeline every month', highlight: true },
      ],
      nestIcon: Award,
      nest: [
        { text: 'Repeatable selling habits built through ' },
        { text: 'daily practice', highlight: true },
      ],
      nestTone: 'ready',
    },
  ],
}

function Highlight({
  children,
  tone,
}: {
  children: string
  tone: HighlightTone
}) {
  return (
    <span
      className={cn(
        'rounded px-1.5 py-0.5 font-medium',
        tone === 'pain' && 'bg-[#FEF2F2] text-[#B91C1C]',
        tone === 'outcome' && 'bg-[#EFF6FF] text-[#1D4ED8]',
        tone === 'ready' && 'bg-[#ECFDF5] text-[#047857]',
      )}
    >
      {children}
    </span>
  )
}

function CopyLine({
  parts,
  tone,
  bodyClassName,
}: {
  parts: CopyPart[]
  tone: HighlightTone
  bodyClassName: string
}) {
  return (
    <p className={cn('text-[0.92rem] leading-snug sm:text-[0.95rem]', bodyClassName)}>
      {parts.map((part, index) =>
        part.highlight ? (
          <Highlight key={`${part.text}-${index}`} tone={tone}>
            {part.text}
          </Highlight>
        ) : part.strong ? (
          <strong key={`${part.text}-${index}`} className="font-semibold text-slate-900">
            {part.text}
          </strong>
        ) : (
          <span key={`${part.text}-${index}`}>{part.text}</span>
        ),
      )}
    </p>
  )
}

function IconWell({
  icon: Icon,
  variant,
}: {
  icon: LucideIcon
  variant: 'today' | 'nest'
}) {
  return (
    <span
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
        variant === 'today' ? 'bg-slate-100 text-[#64748B]' : 'bg-[#DBEAFE] text-[#3B82F6]',
      )}
    >
      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
    </span>
  )
}

export function ProblemSection() {
  const reduceMotion = useReducedMotion()
  const tablistId = useId()
  const [role, setRole] = useState<RoleKey>('reps')
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const rows = CONTENT[role]
  const roleIndex = ROLES.findIndex((item) => item.key === role)

  const fade = useMemo(
    () =>
      reduceMotion
        ? { initial: false as const, animate: { opacity: 1, y: 0 }, exit: { opacity: 1, y: 0 } }
        : {
            initial: { opacity: 0, y: 4 },
            animate: { opacity: 1, y: 0 },
            exit: { opacity: 0, y: 4 },
          },
    [reduceMotion],
  )

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const delta = event.key === 'ArrowRight' ? 1 : -1
    const next = ROLES[(roleIndex + delta + ROLES.length) % ROLES.length]
    setRole(next.key)
  }

  return (
    <section
      id="evidence"
      className="relative z-10 flex h-full min-h-0 flex-col overflow-hidden bg-white"
      aria-labelledby="evidence-heading"
    >
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto flex w-full max-w-5xl flex-col px-4 py-16 pt-[calc(3.75rem+4rem)] sm:px-6 md:py-24 md:pt-[calc(3.75rem+6rem)]">
          <header className="mx-auto max-w-2xl text-center">
            <p className="inline-flex rounded-full bg-[#EFF6FF] px-3 py-1 text-[0.68rem] font-semibold uppercase tracking-wider text-[#3B82F6]">
              THE PROBLEM
            </p>
            <h2
              id="evidence-heading"
              className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl"
            >
              Selling breaks when the process lives in a few reps&apos; heads
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Switch roles to see what changes when every rep practices before the live call.
            </p>
          </header>

          <div className="mt-6 flex justify-center">
            <div
              role="tablist"
              aria-label="Compare by role"
              id={tablistId}
              onKeyDown={onTabKey}
              className="relative inline-flex w-full max-w-sm rounded-full bg-slate-100 p-1 sm:w-auto sm:max-w-none"
            >
              {ROLES.map((item) => {
                const selected = item.key === role
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    id={`${tablistId}-${item.key}`}
                    aria-controls={`${tablistId}-panel`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setRole(item.key)}
                    className={cn(
                      'relative z-10 min-h-[40px] flex-1 rounded-full px-5 text-sm font-medium transition-colors sm:flex-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40',
                      selected ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900',
                    )}
                  >
                    {selected ? (
                      <motion.span
                        layoutId={reduceMotion ? undefined : 'problem-role-pill'}
                        className="absolute inset-0 -z-10 rounded-full bg-white shadow-sm"
                        transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
                      />
                    ) : null}
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={role}
              id={`${tablistId}-panel`}
              role="tabpanel"
              aria-labelledby={`${tablistId}-${role}`}
              initial={fade.initial}
              animate={fade.animate}
              exit={fade.exit}
              transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="mt-6 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 md:gap-6"
            >
              <article className="flex h-full flex-col rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">Today</p>
                <ul className="mt-3 flex flex-1 flex-col">
                  {rows.map((row, index) => (
                    <li
                      key={`today-${role}-${index}`}
                      data-pair={index}
                      onMouseEnter={() => setHoveredIndex(index)}
                      onMouseLeave={() => setHoveredIndex(null)}
                      className={cn(
                        'flex items-start gap-3 rounded-xl px-2 py-3 transition-colors',
                        hoveredIndex === index ? 'bg-slate-50' : 'bg-transparent',
                      )}
                    >
                      <IconWell icon={row.todayIcon} variant="today" />
                      <CopyLine parts={row.today} tone="pain" bodyClassName="text-[#475569]" />
                    </li>
                  ))}
                </ul>
              </article>

              <article className="relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 sm:p-5">
                <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-[#3B82F6]" />
                <p className="text-xs font-semibold uppercase tracking-wider text-[#3B82F6]">
                  With SalesNest
                </p>
                <ul className="mt-3 flex flex-1 flex-col">
                  {rows.map((row, index) => (
                    <li
                      key={`nest-${role}-${index}`}
                      data-pair={index}
                      onMouseEnter={() => setHoveredIndex(index)}
                      onMouseLeave={() => setHoveredIndex(null)}
                      className={cn(
                        'flex items-start gap-3 rounded-xl px-2 py-3 transition-colors',
                        hoveredIndex === index ? 'bg-white/80' : 'bg-transparent',
                      )}
                    >
                      <IconWell icon={row.nestIcon} variant="nest" />
                      <CopyLine
                        parts={row.nest}
                        tone={row.nestTone ?? 'outcome'}
                        bodyClassName="text-slate-800"
                      />
                    </li>
                  ))}
                </ul>
              </article>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
