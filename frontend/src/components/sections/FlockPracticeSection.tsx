'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Flame, Heart, MessageCircle, Newspaper } from 'lucide-react'

const FACES = [
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=96&h=96&auto=format&fit=crop&q=80',
] as const

const NEWS = [
  'New competitor package hit the floor',
  'EV incentive brief just refreshed',
  'Rate talk this week for finance deals',
] as const

const BEFORE_CALL = [
  {
    step: '1',
    title: 'Know the deal',
    body: 'Listing, price, buyer need, and known pushback in one brief.',
    tone: 'sky' as const,
  },
  {
    step: '2',
    title: 'Know the pushback',
    body: 'Objections and talk tracks ready before you dial.',
    tone: 'rose' as const,
  },
  {
    step: '3',
    title: 'Practice once',
    body: 'A short voice scene on that call, not a generic course.',
    tone: 'emerald' as const,
  },
]

/**
 * Flock + Practice desk — open layout, equal columns, no outer cards.
 */
export function FlockPracticeSection() {
  return (
    <section
      id="floor-tools"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-hidden bg-[#f4f7fc]"
      aria-label="Flock and Practice desk"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col px-[clamp(1.25rem,4vw,3rem)] py-[calc(4rem+clamp(1rem,2.5vh,1.75rem))]">
        <header className="reveal mx-auto max-w-2xl text-center">
          <p className="font-mono text-[0.65rem] font-semibold uppercase tracking-[0.28em] text-[#4f8ef7]">
            Floor tools
          </p>
          <h2 className="mt-3 font-[family-name:var(--font-display)] text-[clamp(1.65rem,3.2vw,2.35rem)] font-bold leading-[1.12] tracking-tight text-slate-900">
            Share what works. Prep the next call.
          </h2>
        </header>

        <div className="reveal reveal-delay-2 mt-10 grid grid-cols-1 items-stretch gap-10 lg:mt-12 lg:grid-cols-2 lg:gap-16 xl:gap-20">
          <div className="flex h-full flex-col">
            <div className="flex flex-1 flex-col justify-center">
              <FlockVisual />
            </div>
            <div className="mt-7 text-center lg:text-left">
              <h3 className="font-[family-name:var(--font-display)] text-[1.25rem] font-bold tracking-tight text-slate-900">
                The Flock
              </h3>
              <p className="mx-auto mt-2 max-w-[40ch] text-[0.95rem] leading-relaxed text-slate-500 lg:mx-0">
                Collaborate, appreciate, and share experience. Wins stay on the floor. News keeps
                every seat current.
              </p>
            </div>
          </div>

          <div className="flex h-full flex-col border-t border-dashed border-[#c9daf5] pt-10 lg:border-l lg:border-t-0 lg:pl-16 lg:pt-0 xl:pl-20">
            <div className="flex flex-1 flex-col justify-center">
              <DeskVisual />
            </div>
            <div className="mt-7 text-center lg:text-left">
              <h3 className="font-[family-name:var(--font-display)] text-[1.25rem] font-bold tracking-tight text-slate-900">
                Practice desk
              </h3>
              <p className="mx-auto mt-2 max-w-[40ch] text-[0.95rem] leading-relaxed text-slate-500 lg:mx-0">
                Before a live call, reps walk in knowing the deal, the objections, and one practiced
                answer. Less surprise. More control.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function FlockVisual() {
  const [i, setI] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % NEWS.length), 3400)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 sm:max-w-lg lg:mx-0 lg:max-w-none">
      <div className="flex items-center rounded-full bg-white py-2 pl-2 pr-4 shadow-[0_14px_40px_-18px_rgba(15,23,42,0.4)] ring-1 ring-slate-200/80">
        <div className="flex -space-x-3">
          {FACES.map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt=""
              width={44}
              height={44}
              className="size-11 rounded-full object-cover ring-[3px] ring-white"
            />
          ))}
        </div>
        <p className="ml-3 text-[0.8rem] font-semibold text-slate-700">+12 sharing today</p>
      </div>

      <div className="w-full rounded-2xl bg-white p-4 text-left shadow-[0_12px_32px_-20px_rgba(15,23,42,0.35)] ring-1 ring-slate-200/80">
        <div className="flex gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={FACES[0]}
            alt=""
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-full object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="text-[0.86rem] font-bold text-slate-900">Priya N.</span>
              <span className="text-[0.72rem] text-slate-400">@priya · 4m</span>
              <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[0.6rem] font-semibold text-rose-700">
                Tough Save
              </span>
            </div>
            <p className="mt-2 text-[0.84rem] leading-snug text-slate-700">
              Hit &quot;price is too high&quot; on the EV charger. Closed with the TCO talk track.{' '}
              <span className="font-semibold text-[#2563eb]">@marcus</span> this is the opener.
            </p>
            <div className="mt-3 flex items-center gap-4 text-[0.72rem] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1 text-orange-600">
                <Flame className="size-3.5" aria-hidden />
                18
              </span>
              <span className="inline-flex items-center gap-1 text-rose-500">
                <Heart className="size-3.5" aria-hidden />
                9
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="size-3.5" aria-hidden />
                4
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex w-full items-center gap-2.5 rounded-full bg-white px-3.5 py-2.5 shadow-sm ring-1 ring-slate-200/80">
        <Newspaper className="size-4 shrink-0 text-[#4f8ef7]" aria-hidden />
        <div className="relative min-w-0 flex-1 overflow-hidden text-left">
          <AnimatePresence mode="wait">
            <motion.p
              key={NEWS[i]}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.22 }}
              className="truncate text-[0.8rem] font-medium text-slate-700"
            >
              {NEWS[i]}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

function DeskVisual() {
  const [active, setActive] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => {
      setActive((n) => (n + 1) % BEFORE_CALL.length)
    }, 2800)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div className="mx-auto w-full max-w-md sm:max-w-lg lg:mx-0 lg:max-w-none">
      <div className="mb-4 flex items-center gap-3 text-left">
        <div className="flex -space-x-2">
          {FACES.slice(0, 3).map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt=""
              width={32}
              height={32}
              className="size-8 rounded-full object-cover ring-2 ring-white"
            />
          ))}
        </div>
        <div className="min-w-0">
          <p className="text-[0.84rem] font-bold text-slate-900">Before the next call</p>
          <p className="text-[0.72rem] text-slate-500">Reps walk in ready, not guessing</p>
        </div>
      </div>

      <ul className="space-y-2.5">
        {BEFORE_CALL.map((item, i) => {
          const isActive = i === active
          const tone =
            item.tone === 'sky'
              ? isActive
                ? 'bg-sky-50 ring-sky-200'
                : 'bg-white ring-slate-200/80'
              : item.tone === 'rose'
                ? isActive
                  ? 'bg-rose-50 ring-rose-200'
                  : 'bg-white ring-slate-200/80'
                : isActive
                  ? 'bg-emerald-50 ring-emerald-200'
                  : 'bg-white ring-slate-200/80'
          const stepTone =
            item.tone === 'sky'
              ? 'bg-sky-600'
              : item.tone === 'rose'
                ? 'bg-rose-600'
                : 'bg-emerald-600'

          return (
            <li
              key={item.title}
              className={`flex gap-3 rounded-2xl px-3.5 py-3 text-left shadow-sm ring-1 transition-colors ${tone}`}
            >
              <span
                className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-bold text-white ${stepTone}`}
              >
                {item.step}
              </span>
              <div className="min-w-0">
                <p className="text-[0.86rem] font-semibold text-slate-900">{item.title}</p>
                <p className="mt-0.5 text-[0.78rem] leading-snug text-slate-600">{item.body}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default FlockPracticeSection
