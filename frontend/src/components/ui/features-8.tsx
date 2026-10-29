'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import {
  AlertTriangle,
  ClipboardX,
  Clock,
  DollarSign,
  DoorOpen,
  FileX,
  Hourglass,
  LineChart,
  Repeat,
  Shuffle,
  TrendingDown,
  UserCheck,
  UserMinus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const AUTO_MS = 8000

type Tone = 'rose' | 'amber' | 'slate'

const TONE: Record<Tone, { text: string; chip: string; glow: string }> = {
  rose: {
    text: 'text-[#d2405f]',
    chip: 'bg-[#d2405f]/[0.08] text-[#d2405f] ring-[#d2405f]/15',
    glow: 'bg-[#d2405f]/10',
  },
  amber: {
    text: 'text-[#d07a12]',
    chip: 'bg-[#d07a12]/[0.08] text-[#d07a12] ring-[#d07a12]/15',
    glow: 'bg-[#d07a12]/10',
  },
  slate: {
    text: 'text-slate-500',
    chip: 'bg-slate-100 text-slate-500 ring-slate-200',
    glow: 'bg-slate-400/10',
  },
}

type MetricCard = {
  metric: string
  title: string
  body: string
  icon: LucideIcon
  tone: Tone
}

type InsightCard = {
  role: string
  title: string
  body: string
  icon: LucideIcon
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
        icon: Shuffle,
        tone: 'amber',
      },
      {
        metric: 'Late',
        title: 'Find out after the call',
        body: 'Weak discovery stays hidden until the deal goes cold.',
        icon: Clock,
        tone: 'rose',
      },
      {
        metric: 'Live',
        title: 'Practice on the buyer',
        body: 'Hard objections get tried first with a real prospect.',
        icon: AlertTriangle,
        tone: 'rose',
      },
    ],
    insights: [
      {
        role: 'Managers',
        title: 'Two of six got coached',
        body: 'You cannot sit every call. The rest of the floor waits.',
        icon: UserCheck,
      },
      {
        role: 'Business',
        title: 'Pipeline pays the tuition',
        body: 'Training happens on live revenue. Quota covers learning.',
        icon: DollarSign,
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
        icon: DollarSign,
        tone: 'rose',
      },
      {
        metric: '41%',
        title: 'Teams lose half the floor',
        body: 'Churn restarts ramp every year and burns training already paid for.',
        icon: UserMinus,
        tone: 'amber',
      },
      {
        metric: '84%',
        title: 'Reps who miss quota',
        body: 'Missed number is not a soft skill problem. It is planned cash.',
        icon: TrendingDown,
        tone: 'rose',
      },
    ],
    insights: [
      {
        role: 'Owners',
        title: 'Ramp eats three months of salary',
        body: 'New seats take 3.1 to 3.2 months before they are productive.',
        icon: Hourglass,
      },
      {
        role: 'Finance',
        title: 'Forecast lies until quarter end',
        body: 'Skill gaps hide in pipeline until you cannot hire out of it.',
        icon: LineChart,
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
        icon: UsersRound,
        tone: 'amber',
      },
      {
        metric: 'None',
        title: 'No shared scorecard',
        body: 'Admins cannot tell who is ready. Gut feel replaces evidence.',
        icon: ClipboardX,
        tone: 'rose',
      },
      {
        metric: 'Unread',
        title: 'Playbooks die in Drive',
        body: 'The official deck sits unread. New hires copy the closest peer.',
        icon: FileX,
        tone: 'slate',
      },
    ],
    insights: [
      {
        role: 'Managers',
        title: 'You coach who you can see',
        body: 'Quiet reps who need help most never get the hour.',
        icon: UserCheck,
      },
      {
        role: 'Admins',
        title: 'Content with no proof of use',
        body: 'You ship modules and never know if anyone practiced.',
        icon: FileX,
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
        icon: Clock,
        tone: 'amber',
      },
      {
        metric: 'Gone',
        title: 'Tribal knowledge walks out',
        body: 'When a top rep leaves, the talk track leaves with them.',
        icon: DoorOpen,
        tone: 'rose',
      },
      {
        metric: 'No loop',
        title: 'Enablement without proof',
        body: 'Kickoffs and checkmarks. No practice. No score. No stick.',
        icon: Repeat,
        tone: 'slate',
      },
    ],
    insights: [
      {
        role: 'Owners',
        title: 'You buy seats, not skill',
        body: 'Headcount looks fine. The number slips without a system.',
        icon: DollarSign,
      },
      {
        role: 'Everyone',
        title: 'Trust erodes between floors',
        body: 'Sales, managers, and reps never share one picture of ready.',
        icon: UsersRound,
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
  const heroTone = TONE[hero.tone]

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
                active ? 'bg-[#2f6fe0] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900',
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
        <div className="relative flex flex-col justify-between gap-4 overflow-hidden bg-[#f8fafc] p-5 sm:gap-6 sm:p-[clamp(1.25rem,4vh,2.5rem)] sm:px-10">
          <div
            aria-hidden
            className={cn('pointer-events-none absolute -bottom-24 -right-20 size-64 rounded-full blur-3xl', heroTone.glow)}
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
            <span
              aria-hidden
              className={cn(
                'mb-3 flex size-10 items-center justify-center rounded-xl ring-1 ring-inset motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-500',
                heroTone.chip,
              )}
            >
              <hero.icon className="size-[1.1rem]" strokeWidth={1.9} />
            </span>
            <p
              className={cn(
                'font-[family-name:var(--font-display)] text-[clamp(2.75rem,min(6vw,10vh),5rem)] font-extrabold leading-[0.9] tracking-tight motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-2 motion-safe:duration-500',
                heroTone.text,
              )}
            >
              {hero.metric}
            </p>
            <h4 className="mt-[clamp(0.6rem,1.6vh,1rem)] text-[1.05rem] font-semibold text-slate-900 sm:text-[1.15rem]">
              {hero.title}
            </h4>
            <p className="mt-1 max-w-xs text-[0.86rem] leading-relaxed text-slate-600">{hero.body}</p>
          </div>
        </div>

        <ul className="flex flex-col justify-center divide-y divide-slate-100 px-[clamp(1.25rem,3vw,2.5rem)] py-[clamp(0.25rem,1.6vh,1.25rem)]">
          {restMetrics.map((card) => {
            const t = TONE[card.tone]
            return (
              <PanelRow key={card.title} title={card.title} body={card.body} icon={card.icon} iconClass={t.chip}>
                <span className={cn('font-[family-name:var(--font-display)] text-[clamp(1.15rem,1.8vw,1.4rem)] font-bold leading-none tracking-tight', t.text)}>
                  {card.metric}
                </span>
              </PanelRow>
            )
          })}
          {slide.insights.map((card) => (
            <PanelRow
              key={card.title}
              title={card.title}
              body={card.body}
              icon={card.icon}
              iconClass="bg-slate-100 text-slate-500 ring-slate-200"
            >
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

function PanelRow({
  title,
  body,
  icon: Icon,
  iconClass,
  children,
}: {
  title: string
  body: string
  icon: LucideIcon
  iconClass: string
  children: React.ReactNode
}) {
  return (
    <li className="flex items-center gap-3 py-[clamp(0.6rem,1.7vh,1.15rem)]">
      <span
        aria-hidden
        className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset', iconClass)}
      >
        <Icon className="size-[0.95rem]" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-[0.92rem] font-semibold leading-snug text-slate-900 sm:text-[0.95rem]">{title}</h4>
        <p className="mt-0.5 text-[0.8rem] leading-snug text-slate-500 sm:text-[0.82rem]">{body}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  )
}

export default Features
