'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/utils'

const AUTO_MS = 8000

type MetricCard = {
  metric: string
  title: string
  body: string
}

type InsightCard = {
  role: string
  title: string
  body: string
}

type PainSlide = {
  id: string
  audience: string
  stake: string
  metrics: [MetricCard, MetricCard, MetricCard]
  insights: [InsightCard, InsightCard]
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
      },
      {
        metric: 'Late',
        title: 'Find out after the call',
        body: 'Weak discovery stays hidden until the deal goes cold.',
      },
      {
        metric: 'Live',
        title: 'Practice on the buyer',
        body: 'Hard objections get tried first with a real prospect.',
      },
    ],
    insights: [
      {
        role: 'Managers',
        title: 'Two of six got coached',
        body: 'You cannot sit every call. The rest of the floor waits.',
      },
      {
        role: 'Business',
        title: 'Pipeline pays the tuition',
        body: 'Training happens on live revenue. Quota covers learning.',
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
      },
      {
        metric: '41%',
        title: 'Teams lose half the floor',
        body: 'Churn restarts ramp every year and burns training already paid for.',
      },
      {
        metric: '84%',
        title: 'Reps who miss quota',
        body: 'Missed number is not a soft skill problem. It is planned cash.',
      },
    ],
    insights: [
      {
        role: 'Owners',
        title: 'Ramp eats three months of salary',
        body: 'New seats take 3.1 to 3.2 months before they are productive.',
      },
      {
        role: 'Finance',
        title: 'Forecast lies until quarter end',
        body: 'Skill gaps hide in pipeline until you cannot hire out of it.',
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
      },
      {
        metric: 'None',
        title: 'No shared scorecard',
        body: 'Admins cannot tell who is ready. Gut feel replaces evidence.',
      },
      {
        metric: 'Unread',
        title: 'Playbooks die in Drive',
        body: 'The official deck sits unread. New hires copy the closest peer.',
      },
    ],
    insights: [
      {
        role: 'Managers',
        title: 'You coach who you can see',
        body: 'Quiet reps who need help most never get the hour.',
      },
      {
        role: 'Admins',
        title: 'Content with no proof of use',
        body: 'You ship modules and never know if anyone practiced.',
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
      },
      {
        metric: 'Gone',
        title: 'Tribal knowledge walks out',
        body: 'When a top rep leaves, the talk track leaves with them.',
      },
      {
        metric: 'No loop',
        title: 'Enablement without proof',
        body: 'Kickoffs and checkmarks. No practice. No score. No stick.',
      },
    ],
    insights: [
      {
        role: 'Owners',
        title: 'You buy seats, not skill',
        body: 'Headcount looks fine. The number slips without a system.',
      },
      {
        role: 'Everyone',
        title: 'Trust erodes between floors',
        body: 'Sales, managers, and reps never share one picture of ready.',
      },
    ],
  },
]

export function Features() {
  const [index, setIndex] = useState(0)
  const baseId = useId()
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const count = SLIDES.length
  const slide = SLIDES[index]!

  const go = useCallback(
    (next: number, focus = false) => {
      const i = ((next % count) + count) % count
      setIndex(i)
      const tab = tabRefs.current[i]
      if (focus) tab?.focus({ preventScroll: true })
      const strip = tab?.parentElement
      if (tab && strip) {
        strip.scrollTo({
          left: tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2,
          behavior: 'smooth',
        })
      }
    },
    [count],
  )

  useEffect(() => {
    const id = window.setTimeout(() => go(index + 1), AUTO_MS)
    return () => window.clearTimeout(id)
  }, [go, index])

  const onTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const keys: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: count - 1,
    }
    if (!(e.key in keys)) return
    e.preventDefault()
    go(keys[e.key]!, true)
  }

  const [hero, ...restMetrics] = slide.metrics

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-[clamp(0.9rem,2.6vh,2rem)]">
      <div
        role="tablist"
        aria-label="Who the problem hits"
        className="flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SLIDES.map((s, i) => {
          const active = i === index
          return (
            <button
              key={s.id}
              ref={(el) => {
                tabRefs.current[i] = el
              }}
              id={`${baseId}-tab-${s.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`${baseId}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => go(i)}
              onKeyDown={onTabKeyDown}
              className={cn(
                'relative shrink-0 overflow-hidden whitespace-nowrap rounded-full px-4 py-2 text-[0.8rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4f8ef7]/40 sm:px-5 sm:text-[0.84rem]',
                active ? 'bg-[#0f1f3d] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {s.audience}
            </button>
          )
        })}
      </div>
      <div
        key={slide.id}
        id={`${baseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${baseId}-tab-${slide.id}`}
        className="grid w-full overflow-hidden rounded-[1.5rem] border border-slate-200/80 bg-white shadow-[0_24px_60px_-36px_rgba(15,31,61,0.35),0_2px_6px_-2px_rgba(15,23,42,0.05)] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-300 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
      >
        <div className="relative flex flex-col justify-between gap-4 overflow-hidden bg-[#eef4ff] p-5 sm:gap-6 sm:p-[clamp(1.25rem,4vh,2.5rem)] sm:px-10">
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-24 -right-20 size-64 rounded-full bg-[#4f8ef7]/10 blur-3xl"
          />
          <div className="relative">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-[#2f6fe0]">
              {slide.audience}
            </p>
            <h3 className="mt-2 max-w-sm font-[family-name:var(--font-display)] text-[clamp(1.2rem,min(2.2vw,3.6vh),1.6rem)] font-semibold leading-snug tracking-tight text-slate-900 text-balance">
              {slide.stake}
            </h3>
          </div>

          <div className="relative">
            <p className="font-[family-name:var(--font-display)] text-[clamp(3rem,min(7vw,11vh),5.5rem)] font-extrabold leading-[0.9] tracking-tight text-[#2f6fe0] motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
              {hero.metric}
            </p>
            <h4 className="mt-[clamp(0.6rem,1.6vh,1rem)] text-[1.05rem] font-semibold text-slate-900 sm:text-[1.15rem]">
              {hero.title}
            </h4>
            <p className="mt-1 max-w-xs text-[0.86rem] leading-relaxed text-slate-600">{hero.body}</p>
          </div>
        </div>

        <ul className="flex flex-col justify-center divide-y divide-slate-100 px-[clamp(1.25rem,3vw,2.5rem)] py-[clamp(0.25rem,1.6vh,1.25rem)]">
          {restMetrics.map((card) => (
            <PanelRow key={card.title} title={card.title} body={card.body}>
              <span className="font-[family-name:var(--font-display)] text-[clamp(1.25rem,2vw,1.6rem)] font-bold leading-none tracking-tight text-[#2f6fe0]">
                {card.metric}
              </span>
            </PanelRow>
          ))}
          {slide.insights.map((card) => (
            <PanelRow key={card.title} title={card.title} body={card.body}>
              <span className="rounded-full bg-[#eaf1ff] px-3 py-1 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-[#2f6fe0] ring-1 ring-inset ring-[#4f8ef7]/15">
                {card.role}
              </span>
            </PanelRow>
          ))}
        </ul>
      </div>
    </div>
  )
}

function PanelRow({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-5 py-[clamp(0.6rem,1.7vh,1.15rem)]">
      <div className="min-w-0">
        <h4 className="text-[0.92rem] font-semibold leading-snug text-slate-900 sm:text-[0.95rem]">{title}</h4>
        <p className="mt-0.5 text-[0.8rem] leading-snug text-slate-500 sm:text-[0.82rem]">{body}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  )
}

export default Features
