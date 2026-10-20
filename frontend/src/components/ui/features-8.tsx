'use client'

import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import {
  Banknote,
  Building2,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  GraduationCap,
  PhoneOff,
  TrendingDown,
  Users,
  Wallet,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const AUTO_MS = 7000

type Tone =
  | 'rose'
  | 'amber'
  | 'sky'
  | 'violet'
  | 'emerald'
  | 'orange'
  | 'indigo'
  | 'teal'
  | 'fuchsia'
  | 'lime'

type PainSlide = {
  id: string
  audience: string
  /** Short line under the audience pill */
  stake: string
  cards: [PainCard, PainCard, PainCard, PainCard, PainCard]
}

type PainCard = {
  span: 'hero' | 'mid' | 'wide'
  tone: Tone
  eyebrow?: string
  metric?: string
  title: string
  body: string
  visual: 'wave' | 'eye' | 'chart' | 'wait' | 'risk' | 'wallet' | 'bank' | 'building' | 'grad'
}

const TONE: Record<
  Tone,
  { card: string; metric: string; title: string; body: string; eyebrow: string; iconWrap: string; icon: string }
> = {
  rose: {
    card: 'border-rose-200/90 bg-rose-50 dark:border-rose-400/25 dark:bg-rose-500/10',
    metric: 'text-rose-700 dark:text-rose-300',
    title: 'text-rose-950 dark:text-rose-50',
    body: 'text-rose-900/70 dark:text-rose-100/70',
    eyebrow: 'text-rose-600 dark:text-rose-300',
    iconWrap:
      'border-rose-300/80 bg-rose-100/90 before:border-rose-200/70 dark:border-rose-400/30 dark:bg-rose-500/15 dark:before:border-rose-400/20',
    icon: 'text-rose-700 dark:text-rose-300',
  },
  amber: {
    card: 'border-amber-200/90 bg-amber-50 dark:border-amber-400/25 dark:bg-amber-500/10',
    metric: 'text-amber-800 dark:text-amber-300',
    title: 'text-amber-950 dark:text-amber-50',
    body: 'text-amber-900/70 dark:text-amber-100/70',
    eyebrow: 'text-amber-700 dark:text-amber-300',
    iconWrap:
      'border-amber-300/80 bg-amber-100/80 before:border-amber-200/70 dark:border-amber-400/30 dark:bg-amber-500/15 dark:before:border-amber-400/20',
    icon: 'text-amber-700 dark:text-amber-400',
  },
  sky: {
    card: 'border-sky-200/90 bg-sky-50 dark:border-sky-400/25 dark:bg-sky-500/10',
    metric: 'text-sky-700 dark:text-sky-300',
    title: 'text-sky-950 dark:text-sky-50',
    body: 'text-sky-900/70 dark:text-sky-100/70',
    eyebrow: 'text-sky-700 dark:text-sky-300',
    iconWrap:
      'border-sky-300/80 bg-sky-100/90 before:border-sky-200/70 dark:border-sky-400/30 dark:bg-sky-500/15 dark:before:border-sky-400/20',
    icon: 'text-sky-700 dark:text-sky-300',
  },
  violet: {
    card: 'border-violet-200/90 bg-violet-50 dark:border-violet-400/25 dark:bg-violet-500/10',
    metric: 'text-violet-700 dark:text-violet-300',
    title: 'text-violet-950 dark:text-violet-50',
    body: 'text-violet-900/70 dark:text-violet-100/70',
    eyebrow: 'text-violet-600 dark:text-violet-300',
    iconWrap:
      'border-violet-300/80 bg-violet-100/90 before:border-violet-200/70 dark:border-violet-400/30 dark:bg-violet-500/15 dark:before:border-violet-400/20',
    icon: 'text-violet-700 dark:text-violet-300',
  },
  emerald: {
    card: 'border-emerald-200/90 bg-emerald-50 dark:border-emerald-400/25 dark:bg-emerald-500/10',
    metric: 'text-emerald-700 dark:text-emerald-300',
    title: 'text-emerald-950 dark:text-emerald-50',
    body: 'text-emerald-900/70 dark:text-emerald-100/70',
    eyebrow: 'text-emerald-700 dark:text-emerald-300',
    iconWrap:
      'border-emerald-300/80 bg-emerald-100/90 before:border-emerald-200/70 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:before:border-emerald-400/20',
    icon: 'text-emerald-700 dark:text-emerald-300',
  },
  orange: {
    card: 'border-orange-200/90 bg-orange-50 dark:border-orange-400/25 dark:bg-orange-500/10',
    metric: 'text-orange-700 dark:text-orange-300',
    title: 'text-orange-950 dark:text-orange-50',
    body: 'text-orange-900/70 dark:text-orange-100/70',
    eyebrow: 'text-orange-700 dark:text-orange-300',
    iconWrap:
      'border-orange-300/80 bg-orange-100/90 before:border-orange-200/70 dark:border-orange-400/30 dark:bg-orange-500/15 dark:before:border-orange-400/20',
    icon: 'text-orange-700 dark:text-orange-300',
  },
  indigo: {
    card: 'border-indigo-200/90 bg-indigo-50 dark:border-indigo-400/25 dark:bg-indigo-500/10',
    metric: 'text-indigo-700 dark:text-indigo-300',
    title: 'text-indigo-950 dark:text-indigo-50',
    body: 'text-indigo-900/70 dark:text-indigo-100/70',
    eyebrow: 'text-indigo-600 dark:text-indigo-300',
    iconWrap:
      'border-indigo-300/80 bg-indigo-100/90 before:border-indigo-200/70 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:before:border-indigo-400/20',
    icon: 'text-indigo-700 dark:text-indigo-300',
  },
  teal: {
    card: 'border-teal-200/90 bg-teal-50 dark:border-teal-400/25 dark:bg-teal-500/10',
    metric: 'text-teal-700 dark:text-teal-300',
    title: 'text-teal-950 dark:text-teal-50',
    body: 'text-teal-900/70 dark:text-teal-100/70',
    eyebrow: 'text-teal-700 dark:text-teal-300',
    iconWrap:
      'border-teal-300/80 bg-teal-100/90 before:border-teal-200/70 dark:border-teal-400/30 dark:bg-teal-500/15 dark:before:border-teal-400/20',
    icon: 'text-teal-700 dark:text-teal-300',
  },
  fuchsia: {
    card: 'border-fuchsia-200/90 bg-fuchsia-50 dark:border-fuchsia-400/25 dark:bg-fuchsia-500/10',
    metric: 'text-fuchsia-700 dark:text-fuchsia-300',
    title: 'text-fuchsia-950 dark:text-fuchsia-50',
    body: 'text-fuchsia-900/70 dark:text-fuchsia-100/70',
    eyebrow: 'text-fuchsia-700 dark:text-fuchsia-300',
    iconWrap:
      'border-fuchsia-300/80 bg-fuchsia-100/90 before:border-fuchsia-200/70 dark:border-fuchsia-400/30 dark:bg-fuchsia-500/15 dark:before:border-fuchsia-400/20',
    icon: 'text-fuchsia-700 dark:text-fuchsia-300',
  },
  lime: {
    card: 'border-lime-200/90 bg-lime-50 dark:border-lime-400/25 dark:bg-lime-500/10',
    metric: 'text-lime-800 dark:text-lime-300',
    title: 'text-lime-950 dark:text-lime-50',
    body: 'text-lime-900/70 dark:text-lime-100/70',
    eyebrow: 'text-lime-700 dark:text-lime-300',
    iconWrap:
      'border-lime-300/80 bg-lime-100/90 before:border-lime-200/70 dark:border-lime-400/30 dark:bg-lime-500/15 dark:before:border-lime-400/20',
    icon: 'text-lime-700 dark:text-lime-300',
  },
}

/** Real floor / manager / owner / admin money pain. No hyphens in copy. */
const SLIDES: PainSlide[] = [
  {
    id: 'floor',
    audience: 'Reps and the floor',
    stake: 'Where the process actually breaks for people doing the work',
    cards: [
      {
        span: 'hero',
        tone: 'rose',
        metric: '4x',
        title: 'Four versions of great',
        body: 'Same company, four talk tracks. Each rep invents what good sounds like.',
        visual: 'wave',
      },
      {
        span: 'mid',
        tone: 'amber',
        title: 'You find out after the call',
        body: 'Nobody hears the weak discovery until the deal is already cold.',
        visual: 'eye',
      },
      {
        span: 'mid',
        tone: 'sky',
        title: 'Practice on the buyer',
        body: 'Hard objections get tried for the first time with a real prospect on the line.',
        visual: 'chart',
      },
      {
        span: 'wide',
        tone: 'violet',
        eyebrow: 'Managers',
        title: 'Two of six got coached',
        body: 'You cannot sit every call. The rest of the floor waits while calendars fill up.',
        visual: 'wait',
      },
      {
        span: 'wide',
        tone: 'emerald',
        eyebrow: 'Business',
        title: 'Pipeline pays the tuition',
        body: 'Training happens on live revenue. Quota covers the cost of learning.',
        visual: 'risk',
      },
    ],
  },
  {
    id: 'money',
    audience: 'Owners and finance',
    stake: 'Cash leaving the building before you see it on a dashboard',
    cards: [
      {
        span: 'hero',
        tone: 'orange',
        metric: '$157K',
        title: 'Cost to replace one seat',
        body: 'Three years and two replacement cycles. That number climbs toward $298K for senior roles.',
        visual: 'wave',
      },
      {
        span: 'mid',
        tone: 'rose',
        metric: '41%',
        title: 'Teams lose half the floor',
        body: 'Field orgs that churn that hard restart ramp every year and burn the training you already paid for.',
        visual: 'bank',
      },
      {
        span: 'mid',
        tone: 'amber',
        metric: '84%',
        title: 'Reps who miss quota',
        body: 'Salesforce State of Sales. Missed number is not a soft skill problem. It is cash you planned on.',
        visual: 'wallet',
      },
      {
        span: 'wide',
        tone: 'indigo',
        eyebrow: 'Owners',
        title: 'Ramp eats three months of salary',
        body: 'New seats sit at 3.1 to 3.2 months before they are productive. You pay full cost while they learn on deals.',
        visual: 'building',
      },
      {
        span: 'wide',
        tone: 'teal',
        eyebrow: 'Finance',
        title: 'Forecast lies until quarter end',
        body: 'Skill gaps hide in the pipeline. The miss shows up when you cannot hire your way out of it.',
        visual: 'risk',
      },
    ],
  },
  {
    id: 'managers',
    audience: 'Managers and admins',
    stake: 'What it feels like to run a team without a shared standard',
    cards: [
      {
        span: 'hero',
        tone: 'violet',
        metric: '1:12',
        title: 'Coaching ratio that breaks',
        body: 'One manager, a dozen seats. Live ride alongs do not scale. Feedback becomes whoever yelled loudest.',
        visual: 'wave',
      },
      {
        span: 'mid',
        tone: 'fuchsia',
        title: 'No shared scorecard',
        body: 'Admins cannot tell who is ready for hard deals. Gut feel replaces evidence.',
        visual: 'eye',
      },
      {
        span: 'mid',
        tone: 'sky',
        title: 'Playbooks die in Drive',
        body: 'The official deck sits unread. New hires copy the closest peer instead.',
        visual: 'grad',
      },
      {
        span: 'wide',
        tone: 'amber',
        eyebrow: 'Managers',
        title: 'You coach who you can see',
        body: 'The quiet reps who need help most never get the hour. High performers get more time by default.',
        visual: 'wait',
      },
      {
        span: 'wide',
        tone: 'lime',
        eyebrow: 'Admins',
        title: 'Content with no proof of use',
        body: 'You ship modules and never know if anyone practiced. Completion is a checkbox, not readiness.',
        visual: 'risk',
      },
    ],
  },
  {
    id: 'compound',
    audience: 'The whole company',
    stake: 'How small cracks turn into a bad year',
    cards: [
      {
        span: 'hero',
        tone: 'rose',
        metric: '70%',
        title: 'Time away from selling',
        body: 'Reps still burn most of the week on non selling work. The hard call gets the leftover scraps of prep.',
        visual: 'wave',
      },
      {
        span: 'mid',
        tone: 'orange',
        title: 'Tribal knowledge walks out',
        body: 'When a top rep leaves, the talk track leaves with them. The next hire starts from zero again.',
        visual: 'bank',
      },
      {
        span: 'mid',
        tone: 'indigo',
        title: 'Enablement without a loop',
        body: 'Kickoffs and LMS checkmarks. No voice practice. No score. No way to know if it stuck.',
        visual: 'grad',
      },
      {
        span: 'wide',
        tone: 'emerald',
        eyebrow: 'Owners',
        title: 'You buy seats. You do not buy skill.',
        body: 'Headcount looks fine on paper. The number still slips because the process never became a system.',
        visual: 'building',
      },
      {
        span: 'wide',
        tone: 'fuchsia',
        eyebrow: 'Everyone',
        title: 'Trust erodes between floors',
        body: 'Sales blames product. Managers blame hiring. Reps blame the playbook. Nobody shares one picture of ready.',
        visual: 'wait',
      },
    ],
  },
]

const WAITING = [
  { name: 'Alex R.', initials: 'AR', tone: 'bg-violet-200 text-violet-800' },
  { name: 'Waiting', initials: 'SM', tone: 'bg-slate-200 text-slate-500' },
  { name: 'Still waiting', initials: 'JN', tone: 'bg-slate-200 text-slate-500' },
] as const

const cardBase =
  'relative col-span-full gap-0 overflow-hidden border py-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'

/**
 * Paginated problem statement bento. Arrows + auto slide.
 * Layout from features-8; copy is human money and floor pain.
 */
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
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[72rem] flex-col px-1 sm:px-2 lg:px-4 xl:max-w-[80rem]">
        <div className="relative flex min-h-0 flex-1 items-stretch gap-2 sm:gap-3">
          <button
            type="button"
            onClick={prev}
            className="z-20 my-auto inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/95 text-[color:var(--t1)] shadow-sm backdrop-blur transition-colors hover:bg-[color:var(--s3)]"
            aria-label="Previous problems"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>

          <div className="min-h-0 min-w-0 flex-1 overflow-hidden" aria-live="polite" aria-atomic="true">
            <PainGrid key={slide.id} cards={slide.cards} />
          </div>

          <button
            type="button"
            onClick={next}
            className="z-20 my-auto inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)]/95 text-[color:var(--t1)] shadow-sm backdrop-blur transition-colors hover:bg-[color:var(--s3)]"
            aria-label="Next problems"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>

        <div className="mt-1.5 flex shrink-0 items-center justify-center gap-1.5" role="tablist" aria-label="Problem pages">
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
                i === index
                  ? 'w-6 bg-[color:var(--blue)]'
                  : 'w-1.5 bg-[color:var(--line2)] hover:bg-[color:var(--t3)]',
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
    <div className="mx-auto mt-1.5 h-0.5 w-full max-w-[12rem] shrink-0 overflow-hidden rounded-full bg-[color:var(--line2)]" aria-hidden>
      <div
        className="h-full origin-left rounded-full bg-[color:var(--blue)]"
        style={{
          transformOrigin: 'left center',
          animation: `sn-pain-progress ${AUTO_MS}ms linear forwards`,
          animationPlayState: active ? 'running' : 'paused',
        }}
      />
    </div>
  )
}

function PainGrid({ cards }: { cards: PainSlide['cards'] }) {
  return (
    <div className="relative z-10 grid h-full min-h-0 grid-cols-6 grid-rows-[minmax(0,1.05fr)_minmax(0,1fr)] gap-2.5 sm:gap-3">
      {cards.map((card, i) => (
        <PainCardView key={`${card.title}-${i}`} card={card} />
      ))}
    </div>
  )
}

function PainCardView({ card }: { card: PainCard }) {
  const t = TONE[card.tone]
  const span =
    card.span === 'hero'
      ? 'flex min-h-0 lg:col-span-2'
      : card.span === 'mid'
        ? 'min-h-0 sm:col-span-3 lg:col-span-2'
        : 'min-h-0 lg:col-span-3'

  if (card.span === 'hero') {
    return (
      <Card className={cn(cardBase, span, t.card)}>
        <CardContent className="relative m-auto flex size-full max-w-full flex-col items-center justify-center px-4 py-3 sm:px-5 sm:py-4">
          <div className="relative flex h-14 w-44 items-center sm:h-16 sm:w-52">
            <WaveMark className={cn('absolute inset-0 size-full opacity-60', t.metric)} />
            <span className={cn('mx-auto block w-fit text-4xl font-semibold tracking-tight sm:text-5xl', t.metric)}>
              {card.metric}
            </span>
          </div>
          <h3 className={cn('mt-2 text-center text-lg font-semibold tracking-tight sm:text-xl', t.title)}>
            {card.title}
          </h3>
          <p className={cn('mt-1.5 max-w-[20rem] text-center text-xs leading-snug sm:text-sm', t.body)}>
            {card.body}
          </p>
        </CardContent>
      </Card>
    )
  }

  if (card.span === 'mid') {
    return (
      <Card className={cn(cardBase, span, t.card)}>
        <CardContent className="flex h-full flex-col justify-center px-4 py-3 sm:px-5 sm:py-4">
          <div
            className={cn(
              'relative mx-auto flex size-14 items-center justify-center rounded-full border before:absolute before:-inset-1.5 before:rounded-full before:border sm:size-16',
              t.iconWrap,
            )}
          >
            <VisualIcon visual={card.visual} className={cn('relative z-10 size-6 sm:size-7', t.icon)} />
          </div>
          <div className="relative z-10 mt-2.5 space-y-1 text-center sm:mt-3">
            {card.metric ? (
              <p className={cn('text-2xl font-semibold tabular-nums sm:text-3xl', t.metric)}>{card.metric}</p>
            ) : null}
            <h3 className={cn('text-[15px] font-semibold sm:text-base', t.title)}>{card.title}</h3>
            <p className={cn('text-xs leading-snug sm:text-sm', t.body)}>{card.body}</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const isWait = card.visual === 'wait'
  const isRisk = card.visual === 'risk' || card.visual === 'building'

  return (
    <Card className={cn(cardBase, span, t.card)}>
      <CardContent className="grid h-full grid-cols-1 content-center gap-3 px-4 py-3 sm:grid-cols-2 sm:gap-4 sm:px-5 sm:py-4">
        <div className="relative z-10 flex min-h-0 flex-col justify-center gap-2.5">
          <div
            className={cn(
              'relative flex size-10 items-center justify-center rounded-full border before:absolute before:-inset-1.5 before:rounded-full before:border',
              t.iconWrap,
            )}
          >
            <VisualIcon visual={card.visual} className={cn('relative z-10 size-5', t.icon)} />
          </div>
          <div className="min-w-0 space-y-1">
            {card.eyebrow ? (
              <p className={cn('text-[10px] font-semibold uppercase tracking-[0.12em]', t.eyebrow)}>
                {card.eyebrow}
              </p>
            ) : null}
            <h3 className={cn('text-[15px] font-semibold sm:text-base', t.title)}>{card.title}</h3>
            <p className={cn('text-xs leading-snug sm:text-sm', t.body)}>{card.body}</p>
          </div>
        </div>

        {isWait ? (
          <WaitVisual toneClass={t} />
        ) : isRisk ? (
          <RiskPanel tone={card.tone} />
        ) : (
          <div className="relative hidden items-center justify-center rounded-lg border border-current/10 bg-white/40 p-3 sm:flex dark:bg-black/10">
            <VisualIcon visual={card.visual} className={cn('size-10 opacity-80', t.icon)} />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function WaitVisual({ toneClass }: { toneClass: (typeof TONE)[Tone] }) {
  return (
    <div className={cn('relative hidden min-h-0 sm:block', toneClass.body)}>
      <div className="absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-current/15" aria-hidden />
      <div className="relative flex h-full flex-col justify-center gap-2.5 py-1">
        <div className="relative flex w-[calc(50%+0.75rem)] items-center justify-end gap-1.5">
          <span className="block h-fit rounded-md border border-current/15 bg-white px-1.5 py-0.5 text-[10px] shadow-sm dark:bg-black/20">
            {WAITING[0].name}
          </span>
          <AvatarChip initials={WAITING[0].initials} tone={WAITING[0].tone} size="sm" />
        </div>
        <div className="relative ml-[calc(50%-0.85rem)] flex items-center gap-1.5">
          <AvatarChip initials={WAITING[1].initials} tone={WAITING[1].tone} size="sm" />
          <span className="block h-fit rounded-md border border-dashed border-current/25 bg-white/50 px-1.5 py-0.5 text-[10px] opacity-70 dark:bg-black/15">
            {WAITING[1].name}
          </span>
        </div>
        <div className="relative flex w-[calc(50%+0.75rem)] items-center justify-end gap-1.5">
          <span className="block h-fit rounded-md border border-dashed border-current/25 bg-white/50 px-1.5 py-0.5 text-[10px] opacity-70 dark:bg-black/15">
            {WAITING[2].name}
          </span>
          <AvatarChip initials={WAITING[2].initials} tone={WAITING[2].tone} size="sm" />
        </div>
      </div>
    </div>
  )
}

function RiskPanel({ tone }: { tone: Tone }) {
  const t = TONE[tone]
  return (
    <div
      className={cn(
        'relative hidden min-h-0 flex-col justify-center rounded-lg border bg-white/50 p-2.5 sm:flex dark:bg-black/15',
        t.card.includes('emerald')
          ? 'border-emerald-200/90 dark:border-emerald-400/25'
          : t.card.includes('teal')
            ? 'border-teal-200/90 dark:border-teal-400/25'
            : t.card.includes('indigo')
              ? 'border-indigo-200/90 dark:border-indigo-400/25'
              : t.card.includes('fuchsia')
                ? 'border-fuchsia-200/90 dark:border-fuchsia-400/25'
                : t.card.includes('lime')
                  ? 'border-lime-200/90 dark:border-lime-400/25'
                  : 'border-current/15',
      )}
    >
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <TrendingDown className={cn('size-3.5', t.icon)} aria-hidden />
          <span className={cn('text-[10px] font-medium', t.title)}>Money on the table</span>
        </div>
        <RiskSpark className={cn('h-8 w-full', t.icon)} />
        <div className={cn('flex items-center justify-between gap-2 border-t border-dashed pt-1.5', t.body)}>
          <span className="text-[10px] opacity-80">Shows up late</span>
          <span className={cn('text-xs font-semibold tabular-nums', t.metric)}>Miss</span>
        </div>
      </div>
    </div>
  )
}

function VisualIcon({
  visual,
  className,
}: {
  visual: PainCard['visual']
  className?: string
}) {
  const props = { className, strokeWidth: 1.25 as const, 'aria-hidden': true as const }
  switch (visual) {
    case 'eye':
      return <EyeOff {...props} />
    case 'chart':
      return <PhoneOff {...props} />
    case 'wait':
      return <Users {...props} />
    case 'risk':
      return <PhoneOff {...props} />
    case 'wallet':
      return <Wallet {...props} />
    case 'bank':
      return <Banknote {...props} />
    case 'building':
      return <Building2 {...props} />
    case 'grad':
      return <GraduationCap {...props} />
    case 'wave':
    default:
      return <Users {...props} />
  }
}

function AvatarChip({
  initials,
  tone,
  size,
}: {
  initials: string
  tone: string
  size: 'sm' | 'md'
}) {
  return (
    <div
      className={cn(
        'ring-background flex items-center justify-center rounded-full font-semibold ring-4',
        size === 'sm' ? 'size-7 text-[10px]' : 'size-8 text-xs',
        tone,
      )}
      aria-hidden
    >
      {initials}
    </div>
  )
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

function WaveMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 254 104" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <path
        d="M112.891 97.7022C140.366 97.0802 171.004 94.6715 201.087 87.5116C210.43 85.2881 219.615 82.6412 228.284 78.2473C232.198 76.3179 235.905 73.9942 239.348 71.3124C241.85 69.2557 243.954 66.7571 245.555 63.9408C249.34 57.3235 248.281 50.5341 242.498 45.6109C239.033 42.7237 235.228 40.2703 231.169 38.3054C219.443 32.7209 207.141 28.4382 194.482 25.534C184.013 23.1927 173.358 21.7755 162.64 21.2989C161.376 21.3512 160.113 21.181 158.908 20.796C158.034 20.399 156.857 19.1682 156.962 18.4535C157.115 17.8927 157.381 17.3689 157.743 16.9139C158.104 16.4588 158.555 16.0821 159.067 15.8066C160.14 15.4683 161.274 15.3733 162.389 15.5286C179.805 15.3566 196.626 18.8373 212.998 24.462C220.978 27.2494 228.798 30.4747 236.423 34.1232C240.476 36.1159 244.202 38.7131 247.474 41.8258C254.342 48.2578 255.745 56.9397 251.841 65.4892C249.793 69.8582 246.736 73.6777 242.921 76.6327C236.224 82.0192 228.522 85.4602 220.502 88.2924C205.017 93.7847 188.964 96.9081 172.738 99.2109C153.442 101.949 133.993 103.478 114.506 103.79C91.1468 104.161 67.9334 102.97 45.1169 97.5831C36.0094 95.5616 27.2626 92.1655 19.1771 87.5116C13.839 84.5746 9.1557 80.5802 5.41318 75.7725C-0.54238 67.7259 -1.13794 59.1763 3.25594 50.2827C5.82447 45.3918 9.29572 41.0315 13.4863 37.4319C24.2989 27.5721 37.0438 20.9681 50.5431 15.7272C68.1451 8.8849 86.4883 5.1395 105.175 2.83669C129.045 0.0992292 153.151 0.134761 177.013 2.94256C197.672 5.23215 218.04 9.01724 237.588 16.3889C240.089 17.3418 242.498 18.5197 244.933 19.6446C246.627 20.4387 247.725 21.6695 246.997 23.615C246.455 25.1105 244.814 25.5605 242.63 24.5811C230.322 18.9961 217.233 16.1904 204.117 13.4376C188.761 10.3438 173.2 8.36665 157.558 7.52174C129.914 5.70776 102.154 8.06792 75.2124 14.5228C60.6177 17.8788 46.5758 23.2977 33.5102 30.6161C26.6595 34.3329 20.4123 39.0673 14.9818 44.658C12.9433 46.8071 11.1336 49.1622 9.58207 51.6855C4.87056 59.5336 5.61172 67.2494 11.9246 73.7608C15.2064 77.0494 18.8775 79.925 22.8564 82.3236C31.6176 87.7101 41.3848 90.5291 51.3902 92.5804C70.6068 96.5773 90.0219 97.7419 112.891 97.7022Z"
        fill="currentColor"
      />
    </svg>
  )
}

function RiskSpark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 280 72" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <path
        d="M0 50 L35 46 L70 52 L105 38 L140 44 L175 28 L210 36 L245 18 L280 24 V72 H0 Z"
        fill="currentColor"
        opacity="0.15"
      />
      <path
        d="M0 50 L35 46 L70 52 L105 38 L140 44 L175 28 L210 36 L245 18 L280 24"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  )
}

export default Features
