'use client'

import Image from 'next/image'
import { cn } from '@/lib/utils'

type TestimonialCard = {
  image: string
  name: string
  handle: string
  role: string
  quote: string
  metric: string
}

const ROW_ONE: TestimonialCard[] = [
  {
    image: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&h=200&auto=format&fit=crop&q=80',
    name: 'Sarah Chen',
    handle: '@sarahenablement',
    role: 'VP Sales, Meridian SaaS',
    quote: 'SalesNest turned our scattered onboarding docs into role-play modules our new hires actually finish.',
    metric: '52 days faster ramp',
  },
  {
    image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&h=200&auto=format&fit=crop&q=80',
    name: 'Marcus Williams',
    handle: '@marcusrevops',
    role: 'Revenue Ops, TechPilot',
    quote: 'The readiness view tells managers who needs coaching before a live deal is at risk.',
    metric: '2.1x win-rate lift',
  },
  {
    image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&h=200&auto=format&fit=crop&q=80',
    name: 'Priya Nair',
    handle: '@priyaenablement',
    role: 'Head of Enablement, CloudDock',
    quote: 'Company DNA made our training sound like us. The modules finally match our buyers and objections.',
    metric: '89% rep engagement',
  },
  {
    image: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&h=200&auto=format&fit=crop&q=80',
    name: 'James Gordon',
    handle: '@jamesgtm',
    role: 'CRO, Apex Fintech',
    quote: 'We replaced manual coaching follow-up with AI summaries managers can act on immediately.',
    metric: '23pt score gain',
  },
]

const ROW_TWO: TestimonialCard[] = [
  {
    image: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&h=200&auto=format&fit=crop&q=80',
    name: 'Aisha Patel',
    handle: '@aisharevops',
    role: 'VP RevOps, Hivestack',
    quote: 'SalesNest read our call history and surfaced objection patterns we were missing in training.',
    metric: '4 hrs saved weekly',
  },
  {
    image: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200&h=200&auto=format&fit=crop&q=80',
    name: 'Tom Reeves',
    handle: '@tomenterprise',
    role: 'Enterprise Sales Manager, Orion Cloud',
    quote: 'Reps rehearsed competitive positioning dozens of times before hearing it from a buyer.',
    metric: '68% fewer losses',
  },
  {
    image: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&h=200&auto=format&fit=crop&q=80',
    name: 'Elena Ruiz',
    handle: '@elenacoaches',
    role: 'Sales Director, Northstar',
    quote: 'The voice role-plays feel specific to our market, not like generic sales training content.',
    metric: '31% more practice',
  },
  {
    image: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200&h=200&auto=format&fit=crop&q=80',
    name: 'Avery Johnson',
    handle: '@averygtm',
    role: 'Enablement Lead, VectorAI',
    quote: 'Every new hire gets the same high-quality practice path, and managers can see proof of progress.',
    metric: '12 modules launched',
  },
]

function VerifyIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 48 48" className="inline-block" aria-hidden>
      <polygon
        fill="#42a5f5"
        points="29.62,3 33.053,8.308 39.367,8.624 39.686,14.937 44.997,18.367 42.116,23.995 45,29.62 39.692,33.053 39.376,39.367 33.063,39.686 29.633,44.997 24.005,42.116 18.38,45 14.947,39.692 8.633,39.376 8.314,33.063 3.003,29.633 5.884,24.005 3,18.38 8.308,14.947 8.624,8.633 14.937,8.314 18.367,3.003 23.995,5.884"
      />
      <polygon fill="#fff" points="21.396,31.255 14.899,24.76 17.021,22.639 21.428,27.046 30.996,17.772 33.084,19.926" />
    </svg>
  )
}

function Card({ card }: { card: TestimonialCard }) {
  return (
    <article className="mx-3 w-80 shrink-0 rounded-2xl border border-white/[0.08] bg-[#1C1C1F] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.18)] transition-transform duration-200 hover:-translate-y-0.5 hover:border-white/[0.14]">
      <div className="flex gap-3">
        <Image className="size-11 rounded-full object-cover" src={card.image} alt={card.name} width={44} height={44} />
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <p className="truncate text-sm font-semibold text-[#F2F2F7]">{card.name}</p>
            <VerifyIcon />
          </div>
          <p className="truncate text-xs text-[#8E8E9A]">{card.handle}</p>
        </div>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-[#D8D8E0]">{card.quote}</p>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
        <p className="truncate text-xs text-[#8E8E9A]">{card.role}</p>
        <span className="shrink-0 rounded-full bg-[#4F8EF7]/10 px-2.5 py-1 text-[11px] font-semibold text-[#6FA3FF]">
          {card.metric}
        </span>
      </div>
    </article>
  )
}

function MarqueeRow({
  data,
  reverse = false,
  speed = 28,
}: {
  data: TestimonialCard[]
  reverse?: boolean
  speed?: number
}) {
  const doubled = [...data, ...data]
  return (
    <div className="relative mx-auto w-full max-w-6xl overflow-hidden">
      <div className="pointer-events-none absolute left-0 top-0 z-10 h-full w-16 bg-gradient-to-r from-[#141416] to-transparent sm:w-28" />
      <div
        className={cn('flex min-w-[200%] transform-gpu', reverse ? 'pb-8 pt-3' : 'pb-3 pt-8')}
        style={{
          animation: `salesnestMarquee ${speed}s linear infinite`,
          animationDirection: reverse ? 'reverse' : 'normal',
        }}
      >
        {doubled.map((card, index) => (
          <Card key={`${card.name}-${index}`} card={card} />
        ))}
      </div>
      <div className="pointer-events-none absolute right-0 top-0 z-10 h-full w-16 bg-gradient-to-l from-[#141416] to-transparent sm:w-28" />
    </div>
  )
}

export default function MarqueeTestimonials({
  row1 = ROW_ONE,
  row2 = ROW_TWO,
}: {
  row1?: TestimonialCard[]
  row2?: TestimonialCard[]
}) {
  return (
    <section className="overflow-hidden bg-[#141416] px-5 py-20 sm:px-8 lg:px-12">
      <style>{`
        @keyframes salesnestMarquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-50%); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="salesnestMarquee"] {
            animation: none !important;
          }
        }
      `}</style>
      <div className="mx-auto mb-8 max-w-3xl text-center">
        <div className="section-eyebrow">Social proof</div>
        <h2 className="font-[family-name:var(--font-display)] text-[clamp(2rem,4.5vw,3.25rem)] font-extrabold leading-[1.05] text-[#F2F2F7]">
          Trusted by teams building better reps
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[#8E8E9A]">
          Revenue and enablement leaders use SalesNest to turn company knowledge into practice, coaching, and proof of readiness.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <MarqueeRow data={row1} speed={28} />
        <MarqueeRow data={row2} reverse speed={30} />
      </div>
    </section>
  )
}

export { MarqueeTestimonials as SalesNestTestimonialsMarquee }
