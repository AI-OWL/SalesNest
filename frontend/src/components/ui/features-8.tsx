'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Banknote,
  BookOpen,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  EyeOff,
  GraduationCap,
  PhoneOff,
  TrendingDown,
  Users,
  Wallet,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const AUTO_MS = 8000

type Tone =
  | 'orange'
  | 'rose'
  | 'amber'
  | 'indigo'
  | 'teal'
  | 'violet'
  | 'sky'
  | 'emerald'
  | 'fuchsia'
  | 'lime'

type Visual = 'users' | 'eye' | 'phone' | 'wallet' | 'bank' | 'book' | 'chart' | 'grad' | 'clip' | 'trend'

type MetricCard = {
  metric: string
  title: string
  body: string
  tone: Tone
  visual: Visual
}

type InsightCard = {
  role: string
  title: string
  body: string
  tone: Tone
  people: { initials: string; name: string }[]
}

type PainSlide = {
  id: string
  audience: string
  stake: string
  metrics: [MetricCard, MetricCard, MetricCard]
  insights: [InsightCard, InsightCard]
}

const CARD_BASE =
  'group relative z-0 overflow-hidden rounded-2xl border border-slate-200/55 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_20px_-10px_rgba(15,23,42,0.1)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.19,1,0.22,1)] hover:z-10 hover:-translate-y-2 hover:scale-[1.025] hover:border-slate-300/65 hover:shadow-[0_22px_50px_-18px_rgba(15,23,42,0.2),0_10px_24px_-12px_rgba(79,142,247,0.14)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100'

const CARD_ICON =
  'transition-transform duration-300 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-110 motion-reduce:group-hover:scale-100'

const TONE: Record<
  Tone,
  { card: string; metric: string; title: string; body: string; role: string; icon: string; chip: string }
> = {
  orange: {
    card: CARD_BASE,
    metric: 'text-orange-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-orange-600',
    icon: 'text-orange-600',
    chip: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200/80',
  },
  rose: {
    card: CARD_BASE,
    metric: 'text-rose-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-rose-600',
    icon: 'text-rose-600',
    chip: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/80',
  },
  amber: {
    card: CARD_BASE,
    metric: 'text-amber-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-amber-700',
    icon: 'text-amber-600',
    chip: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80',
  },
  indigo: {
    card: CARD_BASE,
    metric: 'text-indigo-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-indigo-600',
    icon: 'text-indigo-600',
    chip: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80',
  },
  teal: {
    card: CARD_BASE,
    metric: 'text-teal-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-teal-700',
    icon: 'text-teal-600',
    chip: 'bg-teal-50 text-teal-800 ring-1 ring-teal-200/80',
  },
  violet: {
    card: CARD_BASE,
    metric: 'text-violet-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-violet-600',
    icon: 'text-violet-600',
    chip: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200/80',
  },
  sky: {
    card: CARD_BASE,
    metric: 'text-sky-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-sky-700',
    icon: 'text-sky-600',
    chip: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/80',
  },
  emerald: {
    card: CARD_BASE,
    metric: 'text-emerald-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-emerald-700',
    icon: 'text-emerald-600',
    chip: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200/80',
  },
  fuchsia: {
    card: CARD_BASE,
    metric: 'text-fuchsia-600',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-fuchsia-600',
    icon: 'text-fuchsia-600',
    chip: 'bg-fuchsia-50 text-fuchsia-700 ring-1 ring-fuchsia-200/80',
  },
  lime: {
    card: CARD_BASE,
    metric: 'text-lime-700',
    title: 'text-slate-900',
    body: 'text-slate-600',
    role: 'text-lime-700',
    icon: 'text-lime-700',
    chip: 'bg-lime-50 text-lime-800 ring-1 ring-lime-200/80',
  },
}

const SLIDE_EASE = [0.19, 1, 0.22, 1] as const

const cardMotion = {
  hidden: { opacity: 0, y: 14, scale: 0.98 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { delay: i * 0.055, duration: 0.48, ease: SLIDE_EASE },
  }),
}

/** Short copy. No hyphens in marketing lines. */
const SLIDES: PainSlide[] = [
  {
    id: 'floor',
    audience: 'Reps and the floor',
    stake: 'Where the process actually breaks for people doing the work',
    metrics: [
      {
        metric: '4×',
        title: 'Versions of great',
        body: 'Same company, four talk tracks. Each rep invents good.',
        tone: 'rose',
        visual: 'users',
      },
      {
        metric: 'Late',
        title: 'Find out after the call',
        body: 'Weak discovery stays hidden until the deal goes cold.',
        tone: 'amber',
        visual: 'eye',
      },
      {
        metric: 'Live',
        title: 'Practice on the buyer',
        body: 'Hard objections get tried first with a real prospect.',
        tone: 'sky',
        visual: 'phone',
      },
    ],
    insights: [
      {
        role: 'Managers',
        title: 'Two of six got coached',
        body: 'You cannot sit every call. The rest of the floor waits.',
        tone: 'violet',
        people: [
          { initials: 'AR', name: 'Alex' },
          { initials: 'SM', name: 'Sam' },
          { initials: 'JN', name: 'Jordan' },
        ],
      },
      {
        role: 'Business',
        title: 'Pipeline pays the tuition',
        body: 'Training happens on live revenue. Quota covers learning.',
        tone: 'emerald',
        people: [
          { initials: 'MK', name: 'Morgan' },
          { initials: 'TL', name: 'Taylor' },
        ],
      },
    ],
  },
  {
    id: 'money',
    audience: 'Owners and finance',
    stake: 'Cash leaving the building before you see it on a dashboard',
    metrics: [
      {
        metric: '$157K',
        title: 'Cost to replace one seat',
        body: 'Three years, two replacement cycles. Senior roles near $298K.',
        tone: 'orange',
        visual: 'bank',
      },
      {
        metric: '41%',
        title: 'Teams lose half the floor',
        body: 'Churn restarts ramp every year and burns training already paid for.',
        tone: 'rose',
        visual: 'users',
      },
      {
        metric: '84%',
        title: 'Reps who miss quota',
        body: 'Missed number is not a soft skill problem. It is planned cash.',
        tone: 'amber',
        visual: 'wallet',
      },
    ],
    insights: [
      {
        role: 'Owners',
        title: 'Ramp eats three months of salary',
        body: 'New seats take 3.1 to 3.2 months before they are productive.',
        tone: 'indigo',
        people: [
          { initials: 'PR', name: 'Priya' },
          { initials: 'DL', name: 'Daniel' },
          { initials: 'LY', name: 'Liyana' },
        ],
      },
      {
        role: 'Finance',
        title: 'Forecast lies until quarter end',
        body: 'Skill gaps hide in pipeline until you cannot hire out of it.',
        tone: 'teal',
        people: [
          { initials: 'CF', name: 'Casey' },
          { initials: 'RJ', name: 'Riley' },
        ],
      },
    ],
  },
  {
    id: 'managers',
    audience: 'Managers and admins',
    stake: 'What it feels like to run a team without a shared standard',
    metrics: [
      {
        metric: '1:12',
        title: 'Coaching ratio that breaks',
        body: 'One manager, a dozen seats. Live ride alongs do not scale.',
        tone: 'violet',
        visual: 'users',
      },
      {
        metric: 'None',
        title: 'No shared scorecard',
        body: 'Admins cannot tell who is ready. Gut feel replaces evidence.',
        tone: 'fuchsia',
        visual: 'clip',
      },
      {
        metric: 'Unread',
        title: 'Playbooks die in Drive',
        body: 'The official deck sits unread. New hires copy the closest peer.',
        tone: 'sky',
        visual: 'book',
      },
    ],
    insights: [
      {
        role: 'Managers',
        title: 'You coach who you can see',
        body: 'Quiet reps who need help most never get the hour.',
        tone: 'amber',
        people: [
          { initials: 'AR', name: 'Alex' },
          { initials: 'SM', name: 'Waiting' },
          { initials: 'JN', name: 'Waiting' },
        ],
      },
      {
        role: 'Admins',
        title: 'Content with no proof of use',
        body: 'You ship modules and never know if anyone practiced.',
        tone: 'lime',
        people: [
          { initials: 'EN', name: 'Enablement' },
          { initials: 'OP', name: 'Ops' },
        ],
      },
    ],
  },
  {
    id: 'compound',
    audience: 'The whole company',
    stake: 'How small cracks turn into a bad year',
    metrics: [
      {
        metric: '70%',
        title: 'Time away from selling',
        body: 'Hard calls get leftover scraps of prep after non selling work.',
        tone: 'rose',
        visual: 'trend',
      },
      {
        metric: 'Gone',
        title: 'Tribal knowledge walks out',
        body: 'When a top rep leaves, the talk track leaves with them.',
        tone: 'orange',
        visual: 'users',
      },
      {
        metric: 'No loop',
        title: 'Enablement without proof',
        body: 'Kickoffs and checkmarks. No practice. No score. No stick.',
        tone: 'indigo',
        visual: 'grad',
      },
    ],
    insights: [
      {
        role: 'Owners',
        title: 'You buy seats, not skill',
        body: 'Headcount looks fine. The number slips without a system.',
        tone: 'emerald',
        people: [
          { initials: 'OW', name: 'Owner' },
          { initials: 'VP', name: 'VP Sales' },
        ],
      },
      {
        role: 'Everyone',
        title: 'Trust erodes between floors',
        body: 'Sales, managers, and reps never share one picture of ready.',
        tone: 'fuchsia',
        people: [
          { initials: 'SL', name: 'Sales' },
          { initials: 'MG', name: 'Mgr' },
          { initials: 'RP', name: 'Rep' },
        ],
      },
    ],
  },
]

export function Features() {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [mounted, setMounted] = useState(false)
  const reduceMotion = usePrefersReducedMotion()
  const framerReduce = useReducedMotion() ?? false
  const animateSlides = !reduceMotion && !framerReduce
  const count = SLIDES.length
  const slide = SLIDES[index]!
  const slideDirection = useRef(1)

  useEffect(() => {
    setMounted(true)
  }, [])

  const go = useCallback(
    (next: number, direction: 1 | -1 = 1) => {
      slideDirection.current = direction
      setIndex(((next % count) + count) % count)
    },
    [count],
  )

  const prev = useCallback(() => go(index - 1, -1), [go, index])
  const next = useCallback(() => go(index + 1, 1), [go, index])

  useEffect(() => {
    if (!mounted || paused || reduceMotion) return
    const id = window.setInterval(() => go(index + 1, 1), AUTO_MS)
    return () => window.clearInterval(id)
  }, [mounted, paused, reduceMotion, go, index])

  return (
    <section
      className="flex h-full min-h-0 flex-col overflow-hidden bg-transparent"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false)
      }}
    >
      {mounted ? (
        <style>{`@keyframes sn-pain-progress{from{transform:scaleX(0)}to{transform:scaleX(1)}}`}</style>
      ) : null}

      <div className="mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col">
        <div className="mb-3 flex shrink-0 items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-[#3b82f6]">
              {slide.audience}
            </p>
            <p className="mt-0.5 max-w-2xl text-sm leading-snug text-slate-500 sm:text-[0.95rem]">
              {slide.stake}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={prev}
              className="inline-flex size-8 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm transition-all hover:border-[#4f8ef7]/45 hover:text-[#2563eb] hover:shadow-md active:scale-95"
              aria-label="Previous problems"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={next}
              className="inline-flex size-8 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm transition-all hover:border-[#4f8ef7]/45 hover:text-[#2563eb] hover:shadow-md active:scale-95"
              aria-label="Next problems"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden" aria-live="polite" aria-atomic="true">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={slide.id}
              className="flex h-full min-h-0 flex-col"
              custom={slideDirection.current}
              initial={
                animateSlides
                  ? { opacity: 0, x: slideDirection.current > 0 ? 28 : -28, filter: 'blur(6px)' }
                  : false
              }
              animate={
                animateSlides
                  ? { opacity: 1, x: 0, filter: 'blur(0px)' }
                  : { opacity: 1, x: 0 }
              }
              exit={
                animateSlides
                  ? { opacity: 0, x: slideDirection.current > 0 ? -24 : 24, filter: 'blur(4px)' }
                  : { opacity: 1 }
              }
              transition={{ duration: 0.42, ease: SLIDE_EASE }}
            >
              <PainLayout slide={slide} animateCards={animateSlides} />
            </motion.div>
          </AnimatePresence>
        </div>

        <div
          className="mt-3 flex shrink-0 items-center justify-center gap-2"
          role="tablist"
          aria-label="Problem pages"
        >
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`${s.audience}, page ${i + 1} of ${count}`}
              onClick={() => go(i, i >= index ? 1 : -1)}
              className={cn(
                'h-1.5 rounded-full transition-all',
                i === index
                  ? 'w-7 bg-gradient-to-r from-[#4f8ef7] to-[#6366f1]'
                  : 'w-1.5 bg-slate-200 hover:bg-[#4f8ef7]/55',
              )}
            />
          ))}
        </div>

        {mounted && !reduceMotion ? <AutoProgress key={index} active={!paused} /> : null}
      </div>
    </section>
  )
}

function AutoProgress({ active }: { active: boolean }) {
  return (
    <div
      className="mx-auto mt-2 h-0.5 w-full max-w-[10rem] shrink-0 overflow-hidden rounded-full bg-slate-200/90"
      aria-hidden
    >
      <div
        className="h-full origin-left rounded-full bg-[#4f8ef7]"
        style={{
          transformOrigin: 'left center',
          animation: `sn-pain-progress ${AUTO_MS}ms linear forwards`,
          animationPlayState: active ? 'running' : 'paused',
        }}
      />
    </div>
  )
}

function PainLayout({
  slide,
  animateCards,
}: {
  slide: PainSlide
  animateCards: boolean
}) {
  const CardTag = animateCards ? motion.article : 'article'

  return (
    <div className="flex h-full min-h-0 flex-col gap-3.5">
      <div className="grid min-h-0 flex-[1.15] grid-cols-1 gap-3.5 sm:grid-cols-3">
        {slide.metrics.map((card, i) => {
          const t = TONE[card.tone]
          return (
            <CardTag
              key={card.title}
              {...(animateCards
                ? {
                    variants: cardMotion,
                    initial: 'hidden',
                    animate: 'show',
                    custom: i,
                  }
                : {})}
              className="flex min-h-0 flex-col"
            >
              <div className={cn('flex h-full min-h-0 flex-col px-5 py-4 sm:px-5 sm:py-5', t.card)}>
              <div className="flex items-center justify-between gap-3">
                <span
                  className={cn(
                    'inline-flex size-10 shrink-0 items-center justify-center rounded-full',
                    CARD_ICON,
                    t.chip,
                  )}
                  aria-hidden
                >
                  <VisualIcon visual={card.visual} className={cn('size-5', t.icon)} />
                </span>
                <p
                  className={cn(
                    'font-[family-name:var(--font-display)] text-[clamp(1.35rem,2.4vw,1.75rem)] font-bold leading-none tracking-tight',
                    t.metric,
                  )}
                >
                  {card.metric}
                </p>
              </div>
              <h3 className={cn('mt-3 text-[0.98rem] font-semibold leading-snug tracking-tight sm:text-[1.05rem]', t.title)}>
                {card.title}
              </h3>
              <p className={cn('mt-1.5 line-clamp-2 text-[0.82rem] leading-snug sm:text-[0.88rem]', t.body)}>
                {card.body}
              </p>
              </div>
            </CardTag>
          )
        })}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
        {slide.insights.map((card, i) => {
          const t = TONE[card.tone]
          const insightIndex = slide.metrics.length + i
          return (
            <CardTag
              key={card.title}
              {...(animateCards
                ? {
                    variants: cardMotion,
                    initial: 'hidden',
                    animate: 'show',
                    custom: insightIndex,
                  }
                : {})}
              className="min-h-0"
            >
              <div
                className={cn(
                  'grid h-full min-h-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 sm:gap-5 sm:px-5 sm:py-5',
                  t.card,
                )}
              >
              <div className="min-w-0">
                <p className={cn('text-[0.65rem] font-semibold uppercase tracking-[0.2em]', t.role)}>
                  {card.role}
                </p>
                <h3 className={cn('mt-1.5 text-[0.98rem] font-semibold leading-snug tracking-tight sm:text-[1.05rem]', t.title)}>
                  {card.title}
                </h3>
                <p className={cn('mt-1.5 line-clamp-2 text-[0.82rem] leading-snug sm:text-[0.88rem]', t.body)}>
                  {card.body}
                </p>
              </div>
              <PeopleStack people={card.people} chipClass={t.chip} />
              </div>
            </CardTag>
          )
        })}
      </div>
    </div>
  )
}

function PeopleStack({
  people,
  chipClass,
}: {
  people: InsightCard['people']
  chipClass: string
}) {
  return (
    <ul className="flex shrink-0 -space-x-2" aria-hidden>
      {people.map((person, i) => (
        <li
          key={`${person.initials}-${i}`}
          title={person.name}
          className={cn(
            'flex size-10 items-center justify-center rounded-full border-2 border-white text-[0.7rem] font-bold shadow-sm sm:size-11 sm:text-[0.75rem]',
            chipClass,
            i > 0 && 'opacity-90',
          )}
        >
          {person.initials}
        </li>
      ))}
    </ul>
  )
}

function VisualIcon({ visual, className }: { visual: Visual; className?: string }) {
  const props = { className, strokeWidth: 1.75 as const, 'aria-hidden': true as const }
  const map: Record<Visual, ReactNode> = {
    users: <Users {...props} />,
    eye: <EyeOff {...props} />,
    phone: <PhoneOff {...props} />,
    wallet: <Wallet {...props} />,
    bank: <Banknote {...props} />,
    book: <BookOpen {...props} />,
    chart: <ChartNoAxesCombined {...props} />,
    grad: <GraduationCap {...props} />,
    clip: <ClipboardList {...props} />,
    trend: <TrendingDown {...props} />,
  }
  return map[visual]
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

export default Features
