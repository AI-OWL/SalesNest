'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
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

const TONE: Record<
  Tone,
  { card: string; metric: string; title: string; body: string; role: string; icon: string; chip: string }
> = {
  orange: {
    card: 'border-orange-300/70 bg-orange-100',
    metric: 'text-orange-600',
    title: 'text-orange-950',
    body: 'text-orange-900/75',
    role: 'text-orange-600',
    icon: 'text-orange-600',
    chip: 'bg-orange-200/80 text-orange-700',
  },
  rose: {
    card: 'border-rose-300/70 bg-rose-100',
    metric: 'text-rose-600',
    title: 'text-rose-950',
    body: 'text-rose-900/75',
    role: 'text-rose-600',
    icon: 'text-rose-600',
    chip: 'bg-rose-200/80 text-rose-700',
  },
  amber: {
    card: 'border-amber-300/70 bg-amber-100',
    metric: 'text-amber-600',
    title: 'text-amber-950',
    body: 'text-amber-900/75',
    role: 'text-amber-700',
    icon: 'text-amber-700',
    chip: 'bg-amber-200/80 text-amber-800',
  },
  indigo: {
    card: 'border-indigo-300/70 bg-indigo-100',
    metric: 'text-indigo-600',
    title: 'text-indigo-950',
    body: 'text-indigo-900/75',
    role: 'text-indigo-600',
    icon: 'text-indigo-600',
    chip: 'bg-indigo-200/80 text-indigo-700',
  },
  teal: {
    card: 'border-teal-300/70 bg-teal-100',
    metric: 'text-teal-600',
    title: 'text-teal-950',
    body: 'text-teal-900/75',
    role: 'text-teal-700',
    icon: 'text-teal-700',
    chip: 'bg-teal-200/80 text-teal-800',
  },
  violet: {
    card: 'border-violet-300/70 bg-violet-100',
    metric: 'text-violet-600',
    title: 'text-violet-950',
    body: 'text-violet-900/75',
    role: 'text-violet-600',
    icon: 'text-violet-600',
    chip: 'bg-violet-200/80 text-violet-700',
  },
  sky: {
    card: 'border-sky-300/70 bg-sky-100',
    metric: 'text-sky-600',
    title: 'text-sky-950',
    body: 'text-sky-900/75',
    role: 'text-sky-700',
    icon: 'text-sky-600',
    chip: 'bg-sky-200/80 text-sky-700',
  },
  emerald: {
    card: 'border-emerald-300/70 bg-emerald-100',
    metric: 'text-emerald-600',
    title: 'text-emerald-950',
    body: 'text-emerald-900/75',
    role: 'text-emerald-700',
    icon: 'text-emerald-700',
    chip: 'bg-emerald-200/80 text-emerald-800',
  },
  fuchsia: {
    card: 'border-fuchsia-300/70 bg-fuchsia-100',
    metric: 'text-fuchsia-600',
    title: 'text-fuchsia-950',
    body: 'text-fuchsia-900/75',
    role: 'text-fuchsia-600',
    icon: 'text-fuchsia-600',
    chip: 'bg-fuchsia-200/80 text-fuchsia-700',
  },
  lime: {
    card: 'border-lime-300/70 bg-lime-100',
    metric: 'text-lime-700',
    title: 'text-lime-950',
    body: 'text-lime-900/75',
    role: 'text-lime-700',
    icon: 'text-lime-700',
    chip: 'bg-lime-200/80 text-lime-800',
  },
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
  const count = SLIDES.length
  const slide = SLIDES[index]!

  useEffect(() => {
    setMounted(true)
  }, [])

  const go = useCallback(
    (next: number) => {
      setIndex(((next % count) + count) % count)
    },
    [count],
  )

  const prev = useCallback(() => go(index - 1), [go, index])
  const next = useCallback(() => go(index + 1), [go, index])

  useEffect(() => {
    if (!mounted || paused || reduceMotion) return
    const id = window.setInterval(() => go(index + 1), AUTO_MS)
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
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-[#4f8ef7]">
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
              className="inline-flex size-8 items-center justify-center rounded-full border border-[#c9daf5] bg-white text-slate-700 transition-colors hover:border-[#4f8ef7]/50 hover:text-[#2563eb]"
              aria-label="Previous problems"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={next}
              className="inline-flex size-8 items-center justify-center rounded-full border border-[#c9daf5] bg-white text-slate-700 transition-colors hover:border-[#4f8ef7]/50 hover:text-[#2563eb]"
              aria-label="Next problems"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden" aria-live="polite" aria-atomic="true">
          <PainLayout key={slide.id} slide={slide} />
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
              onClick={() => go(i)}
              className={cn(
                'h-1.5 rounded-full transition-all',
                i === index ? 'w-7 bg-[#4f8ef7]' : 'w-1.5 bg-[#c9daf5] hover:bg-[#4f8ef7]/60',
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
      className="mx-auto mt-2 h-0.5 w-full max-w-[10rem] shrink-0 overflow-hidden rounded-full bg-[#c9daf5]"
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

function PainLayout({ slide }: { slide: PainSlide }) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="grid min-h-0 flex-[1.15] grid-cols-1 gap-3 sm:grid-cols-3">
        {slide.metrics.map((card) => {
          const t = TONE[card.tone]
          return (
            <article
              key={card.title}
              className={cn(
                'flex min-h-0 flex-col overflow-hidden rounded-2xl border px-5 py-4 sm:px-5 sm:py-5',
                t.card,
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  className={cn(
                    'inline-flex size-10 shrink-0 items-center justify-center rounded-full',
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
            </article>
          )
        })}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
        {slide.insights.map((card) => {
          const t = TONE[card.tone]
          return (
            <article
              key={card.title}
              className={cn(
                'grid min-h-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 overflow-hidden rounded-2xl border px-5 py-4 sm:gap-5 sm:px-5 sm:py-5',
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
            </article>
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
