'use client'

import type { ReactNode } from 'react'
import Image from 'next/image'
import { motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, Calendar, EyeOff, Phone } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { PainPointVisualId } from '@/components/sections/painPointsItems'

const ACCENT = '#4f8ef7'

function VisualShell({
  children,
  caption,
  className,
}: {
  children: ReactNode
  caption: string
  className?: string
}) {
  return (
    <motion.div
      className={cn('relative flex h-full min-h-0 w-full flex-col gap-3', className)}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_8px_28px_-18px_rgba(15,23,42,0.2)]">
        {children}
      </div>
      <p className="shrink-0 rounded-xl bg-white px-3.5 py-2.5 text-[13px] font-medium leading-snug text-slate-600 ring-1 ring-slate-200/90">
        {caption}
      </p>
    </motion.div>
  )
}

function Avatar({
  src,
  alt,
  size = 44,
  className,
}: {
  src: string
  alt: string
  size?: number
  className?: string
}) {
  return (
    <span
      className={cn('relative inline-block shrink-0 overflow-hidden rounded-full bg-slate-200 shadow-sm', className)}
      style={{ width: size, height: size, borderRadius: 9999 }}
    >
      <Image
        src={src}
        alt={alt}
        width={size}
        height={size}
        className="block size-full rounded-full object-cover"
        style={{ borderRadius: 9999 }}
      />
    </span>
  )
}

const stagger = (i: number, reduce: boolean) =>
  reduce
    ? { initial: false as const, animate: { opacity: 1, y: 0, scale: 1 } }
    : {
        initial: { opacity: 0, y: 14, scale: 0.96 },
        animate: { opacity: 1, y: 0, scale: 1 },
        transition: { delay: 0.06 + i * 0.08, duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
      }

/** 1 — Inconsistent training: dense 2×2 pitch board */
function TrainingVisual() {
  const reduce = useReducedMotion() ?? false
  const reps = [
    {
      name: 'Alex Chen',
      role: 'Enterprise AE',
      tag: 'Always discount',
      note: 'Leads with price before pain',
      impact: 'Margin erodes before value lands',
      photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&h=120&fit=crop&q=80',
      tint: 'from-sky-50 to-white',
    },
    {
      name: 'Sam Ortiz',
      role: 'Mid-market',
      tag: 'Jump to demo',
      note: 'Skips discovery entirely',
      impact: 'Wrong buyers reach late stage',
      photo: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&h=120&fit=crop&q=80',
      tint: 'from-violet-50 to-white',
    },
    {
      name: 'Mia Park',
      role: 'New hire',
      tag: 'Feature dump',
      note: 'Talks features, not outcomes',
      impact: 'Buyers leave without a clear why',
      photo: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=120&h=120&fit=crop&q=80',
      tint: 'from-amber-50 to-white',
    },
    {
      name: 'Jordan Lee',
      role: 'Top performer',
      tag: 'Discovery first',
      note: 'The standard others never see',
      impact: 'Wins stay tribal, not transferable',
      photo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&h=120&fit=crop&q=80',
      tint: 'from-emerald-50 to-white',
    },
  ]

  return (
    <VisualShell caption="Same company. Four different versions of “great.” No shared playbook means no shared standard.">
      <div className="flex h-full min-h-0 flex-col gap-3 p-3.5 sm:p-4">
        <div className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div>
            <p className="text-[12px] font-semibold text-slate-800">Pitch board · same product</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              What each rep actually says on the floor this week
            </p>
          </div>
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
            4 standards
          </span>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-2.5">
          {reps.map((rep, i) => (
            <motion.div
              key={rep.name}
              className={cn(
                'flex flex-col rounded-2xl border border-slate-200/90 bg-gradient-to-br p-3 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.25)] sm:p-3.5',
                rep.tint,
              )}
              {...stagger(i, reduce)}
              whileHover={reduce ? undefined : { y: -2, transition: { duration: 0.18 } }}
            >
              <div className="flex items-center gap-2.5">
                <Avatar src={rep.photo} alt={rep.name} size={40} />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-slate-900">{rep.name}</p>
                  <p className="truncate text-[11px] text-slate-500">{rep.role}</p>
                </div>
              </div>
              <span
                className="mt-2.5 inline-flex w-fit rounded-full px-2.5 py-1 text-[11px] font-semibold"
                style={{ background: 'rgba(79,142,247,0.12)', color: ACCENT }}
              >
                {rep.tag}
              </span>
              <p className="mt-1.5 text-[12px] leading-snug text-slate-600">{rep.note}</p>
              <p className="mt-auto border-t border-slate-200/70 pt-2 text-[11px] font-medium leading-snug text-slate-500">
                Result: {rep.impact}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </VisualShell>
  )
}

/** 2 — Limited visibility: calendar of calls + fog + forecast miss */
function VisibilityVisual() {
  const reduce = useReducedMotion() ?? false
  const days = [
    { d: 'Mon', calls: 3, seen: true, label: '2 heard' },
    { d: 'Tue', calls: 2, seen: true, label: 'Heard' },
    { d: 'Wed', calls: 4, seen: false, label: '4 missed' },
    { d: 'Thu', calls: 3, seen: false, label: '3 missed' },
    { d: 'Fri', calls: 5, seen: false, label: '5 missed' },
    { d: 'Mon', calls: 2, seen: false, label: '2 missed' },
    { d: 'Tue', calls: 3, seen: false, label: '3 missed' },
    { d: 'Wed', calls: 1, seen: true, label: 'Heard' },
  ]

  const unheard = [
    { rep: 'Sam', theme: 'Price pushback', when: 'Wed · 2:14p' },
    { rep: 'Leo', theme: 'Competitor displace', when: 'Thu · 11:02a' },
    { rep: 'Eva', theme: 'Timing / budget', when: 'Fri · 4:40p' },
    { rep: 'Raj', theme: 'Stakeholder map', when: 'Mon · 9:20a' },
  ]

  const heard = days.filter((d) => d.seen).length
  const missed = days.length - heard

  return (
    <VisualShell caption="Skill gaps stay hidden until the quarter closes. By then the forecast is already wrong.">
      <div className="flex h-full min-h-0 flex-col gap-3 p-3.5 sm:p-4">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200/80">
              <Calendar className="size-4" strokeWidth={1.75} />
            </span>
            <div>
              <p className="text-[13px] font-semibold text-slate-900">Team call coverage</p>
              <p className="text-[11px] text-slate-500">Manager view · last 8 selling days</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
            <EyeOff className="size-3" />
            Blind spots
          </span>
        </div>

        <div className="grid shrink-0 grid-cols-3 gap-2">
          <div className="rounded-xl border border-[#4f8ef7]/20 bg-[#4f8ef7]/[0.06] px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Calls heard</p>
            <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-slate-900">{heard}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">You were on the line</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
            <p className="text-[11px] font-medium text-amber-800/80">Unreviewed</p>
            <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-amber-950">{missed}</p>
            <p className="mt-0.5 text-[10px] text-amber-700/70">No coaching signal</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Visibility</p>
            <p className="mt-0.5 text-[20px] font-semibold tabular-nums text-slate-900">
              {Math.round((heard / days.length) * 100)}%
            </p>
            <p className="mt-0.5 text-[10px] text-slate-400">Of live pipeline days</p>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="flex min-h-0 flex-col rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
              <p className="text-[12px] font-semibold text-slate-800">Day by day</p>
              <div className="flex items-center gap-3 text-[10px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-sm bg-[#4f8ef7]/80" /> Heard
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-sm bg-amber-300" /> Missed
                </span>
              </div>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-4 gap-1.5 sm:grid-cols-8 sm:gap-2">
              {days.map((day, i) => (
                <motion.div
                  key={`${day.d}-${i}`}
                  className={cn(
                    'relative flex min-h-[5.5rem] flex-col items-center justify-end gap-1.5 rounded-lg border p-1.5 sm:min-h-0 sm:p-2',
                    day.seen
                      ? 'border-[#4f8ef7]/25 bg-[#4f8ef7]/[0.07]'
                      : 'border-amber-200/80 bg-amber-50/80',
                  )}
                  {...stagger(i, reduce)}
                >
                  {!day.seen ? (
                    <span
                      className="absolute inset-0 rounded-lg bg-white/40 backdrop-blur-[1.5px]"
                      aria-hidden
                    />
                  ) : null}
                  <div
                    className="relative z-[1] flex w-full flex-1 flex-col justify-end gap-1"
                    style={{ minHeight: '58%' }}
                  >
                    {Array.from({ length: Math.min(day.calls, 4) }).map((_, bar) => (
                      <span
                        key={bar}
                        className={cn(
                          'w-full rounded-sm',
                          day.seen ? 'bg-[#4f8ef7]/75' : 'bg-amber-300/80',
                        )}
                        style={{ height: `${22 + bar * 10}%`, minHeight: 6 }}
                      />
                    ))}
                  </div>
                  <span className="relative z-[1] text-[10px] font-semibold text-slate-600">{day.d}</span>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="flex min-h-0 flex-col rounded-xl border border-amber-200/80 bg-amber-50/40 p-3">
            <p className="shrink-0 text-[12px] font-semibold text-amber-950">What you never heard</p>
            <p className="mt-0.5 shrink-0 text-[11px] leading-snug text-amber-800/80">
              Live objections on days you were not reviewing.
            </p>
            <ul className="mt-2.5 flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
              {unheard.map((row, i) => (
                <motion.li
                  key={row.rep}
                  className="flex items-start justify-between gap-2 rounded-lg border border-amber-200/70 bg-white px-2.5 py-2"
                  {...stagger(i + 2, reduce)}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-semibold text-slate-900">
                      {row.rep} · {row.theme}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">{row.when}</p>
                  </div>
                  <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Unheard
                  </span>
                </motion.li>
              ))}
            </ul>
          </div>
        </div>

        <motion.div
          className="flex shrink-0 items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.3 }}
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="text-[13px] font-semibold text-amber-900">Forecast missed by 18%</p>
            <p className="mt-0.5 text-[12px] leading-snug text-amber-800/90">
              Objection gaps lived on the calls you never heard. Coaching arrived after pipeline
              slipped.
            </p>
          </div>
        </motion.div>
      </div>
    </VisualShell>
  )
}

/** 3 — Coaching capacity: full-bleed orbit + status list */
function CoachingVisual() {
  const reduce = useReducedMotion() ?? false
  const nodes = [
    {
      label: 'John',
      angle: -75,
      on: true,
      photo: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&fit=crop&crop=face&q=80',
    },
    {
      label: 'Mia',
      angle: 15,
      on: true,
      photo: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=96&h=96&fit=crop&crop=face&q=80',
    },
    {
      label: 'Sam',
      angle: 65,
      on: false,
      photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=96&h=96&fit=crop&crop=face&q=80',
    },
    {
      label: 'Leo',
      angle: 125,
      on: false,
      photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=96&h=96&fit=crop&crop=face&q=80',
    },
    {
      label: 'Eva',
      angle: 180,
      on: false,
      photo: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=96&h=96&fit=crop&crop=face&q=80',
    },
    {
      label: 'Raj',
      angle: 245,
      on: false,
      photo: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=96&h=96&fit=crop&crop=face&q=80',
    },
  ]
  const r = 118

  return (
    <VisualShell caption="2 of 6 reps coached this week. Calendar capacity, not skill need, decides who improves.">
      <div className="flex h-full min-h-0 flex-col gap-3 p-3.5 sm:p-4">
        <div className="relative min-h-0 flex-[1.15] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/50">
          <div className="absolute inset-x-0 top-0 z-[4] flex items-center justify-between gap-2 border-b border-slate-100 bg-white/95 px-3.5 py-2.5">
            <div>
              <p className="text-[12px] font-semibold text-slate-800">Your coaching reach</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Who got time vs who is still in the queue</p>
            </div>
            <p className="text-[11px] text-slate-500">
              <span className="font-medium text-[#4f8ef7]">Solid</span> = coached ·{' '}
              <span className="font-medium text-slate-600">Dashed</span> = waiting
            </p>
          </div>
          <div className="absolute inset-x-0 bottom-0 top-[48px]">
            <svg viewBox="0 0 320 320" className="absolute inset-0 h-full w-full" aria-hidden>
              <circle cx="160" cy="160" r="118" fill="none" stroke="#e2e8f0" strokeWidth="1.5" />
              <circle
                cx="160"
                cy="160"
                r="72"
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
              {nodes.map((n, i) => {
                const rad = (n.angle * Math.PI) / 180
                const x = 160 + Math.cos(rad) * r
                const y = 160 + Math.sin(rad) * r
                return (
                  <motion.line
                    key={`line-${n.label}`}
                    x1="160"
                    y1="160"
                    x2={x}
                    y2={y}
                    stroke={n.on ? ACCENT : '#94a3b8'}
                    strokeWidth={n.on ? 2.5 : 1.5}
                    strokeDasharray={n.on ? undefined : '5 5'}
                    initial={reduce ? false : { opacity: 0 }}
                    animate={{ opacity: n.on ? 1 : 0.45 }}
                    transition={{ duration: 0.4, delay: 0.12 + i * 0.04 }}
                  />
                )
              })}
            </svg>
            <div className="absolute left-1/2 top-1/2 z-[2] flex size-[78px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-[#4f8ef7] text-white shadow-lg ring-4 ring-[#4f8ef7]/25">
              <span className="text-[13px] font-semibold leading-none">You</span>
              <span className="mt-1 text-[10px] opacity-80">Manager</span>
            </div>
            {nodes.map((n, i) => {
              const rad = (n.angle * Math.PI) / 180
              const x = 50 + Math.cos(rad) * (r / 320) * 100
              const y = 50 + Math.sin(rad) * (r / 320) * 100
              return (
                <motion.div
                  key={n.label}
                  className={cn(
                    'absolute z-[3] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1',
                    !n.on && 'opacity-50',
                  )}
                  style={{ left: `${x}%`, top: `${y}%` }}
                  {...stagger(i, reduce)}
                >
                  <span
                    className={cn(
                      'inline-flex overflow-hidden rounded-full',
                      n.on ? 'ring-2 ring-[#4f8ef7] ring-offset-2' : 'ring-1 ring-slate-200',
                    )}
                  >
                    <Avatar src={n.photo} alt={n.label} size={42} />
                  </span>
                  <span className="rounded-md bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-slate-800 shadow-sm">
                    {n.label}
                  </span>
                </motion.div>
              )
            })}
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2">
          <div className="rounded-xl border border-[#4f8ef7]/25 bg-[#4f8ef7]/8 px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4f8ef7]">
              Coached this week
            </p>
            <p className="mt-0.5 text-[15px] font-semibold text-slate-900">John and Mia</p>
            <p className="mt-1 text-[12px] leading-snug text-slate-600">
              Got live 1:1 time. The only two who fit on your calendar.
            </p>
            <p className="mt-2 text-[11px] font-medium text-[#4f8ef7]">2 of 6 · 33% coverage</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Still waiting
            </p>
            <p className="mt-0.5 text-[15px] font-semibold text-slate-900">Sam, Leo, Eva, Raj</p>
            <p className="mt-1 text-[12px] leading-snug text-slate-600">
              No coaching slot left. Skill gaps stay unheard until a deal slips.
            </p>
            <p className="mt-2 text-[11px] font-medium text-slate-500">Next open slot: next week</p>
          </div>
        </div>

        <div className="shrink-0 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Why this breaks
          </p>
          <p className="mt-1 text-[12px] leading-snug text-slate-600">
            Coaching becomes a privilege for whoever gets on the calendar first, not a system that reaches every rep who needs it.
          </p>
        </div>
      </div>
    </VisualShell>
  )
}

/** 4 — Live revenue: full chat panel filling the card */
function RevenueVisual() {
  const reduce = useReducedMotion() ?? false
  const messages = [
    {
      side: 'them' as const,
      label: 'Dana · VP Ops',
      photo: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=80&h=80&fit=crop&q=80',
      text: 'We already have a vendor for this. Why switch now?',
    },
    {
      side: 'us' as const,
      label: 'Rep · first live call',
      photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=80&h=80&fit=crop&q=80',
      text: 'Uh… well, our product is newer, so…',
    },
    {
      side: 'them' as const,
      label: 'Dana · VP Ops',
      photo: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=80&h=80&fit=crop&q=80',
      text: 'That is not a reason to rip out what works.',
    },
  ]

  return (
    <VisualShell caption="Discovery practiced on a live deal. Revenue at risk before anyone can coach the miss.">
      <div className="flex h-full min-h-0 flex-col gap-3 p-3.5 sm:p-4">
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/40">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Avatar
                src="https://images.unsplash.com/photo-1560250097-0b93528c311a?w=80&h=80&fit=crop&q=80"
                alt="Prospect"
                size={40}
              />
              <div>
                <p className="text-[13px] font-semibold text-slate-900">Dana Park · VP Ops</p>
                <p className="text-[11px] text-slate-500">Acme Fleet · Discovery · $180k ACV</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600 ring-1 ring-red-100">
              <span className="size-1.5 rounded-full bg-red-500 motion-safe:animate-pulse" aria-hidden />
              LIVE
            </span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden bg-slate-50/60 px-4 py-4">
            {messages.map((m, i) => (
              <motion.div
                key={`${m.side}-${i}`}
                className={cn('flex gap-2.5', m.side === 'us' && 'flex-row-reverse')}
                {...stagger(i, reduce)}
              >
                <Avatar src={m.photo} alt="" size={30} />
                <div
                  className={cn(
                    'max-w-[82%] rounded-2xl px-3.5 py-2.5',
                    m.side === 'them'
                      ? 'rounded-tl-md bg-white ring-1 ring-slate-200'
                      : 'rounded-tr-md border border-[#4f8ef7]/25 bg-[#4f8ef7]/10',
                  )}
                >
                  <p
                    className={cn(
                      'text-[11px] font-semibold',
                      m.side === 'them' ? 'text-slate-500' : 'text-[#4f8ef7]',
                    )}
                  >
                    {m.label}
                  </p>
                  <p className="mt-0.5 text-[13px] leading-snug text-slate-800">{m.text}</p>
                </div>
              </motion.div>
            ))}

            <motion.div
              className="mt-auto flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5"
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.28 }}
            >
              <Phone className="size-3.5 shrink-0 text-amber-700" />
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-amber-100">
                <motion.div
                  className="h-full rounded-full bg-amber-400"
                  initial={{ width: '0%' }}
                  animate={{ width: '38%' }}
                  transition={{ delay: 0.5, duration: 0.6, ease: 'easeOut' }}
                />
              </div>
              <span className="shrink-0 text-[12px] font-semibold text-amber-800">Deal at risk</span>
            </motion.div>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2">
          <div className="rounded-xl border border-red-100 bg-red-50/70 px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-red-600">What just happened</p>
            <p className="mt-1 text-[12px] leading-snug text-red-900/80">
              Rep froze on a competitive displace. Practice is happening with real pipeline on the line.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">What should happen</p>
            <p className="mt-1 text-[12px] leading-snug text-slate-600">
              Hard objections get rehearsed before the live call, not during the one call that matters.
            </p>
          </div>
        </div>
      </div>
    </VisualShell>
  )
}

export function PainPointVisual({ id }: { id: PainPointVisualId }) {
  switch (id) {
    case 'training':
      return <TrainingVisual />
    case 'visibility':
      return <VisibilityVisual />
    case 'coaching':
      return <CoachingVisual />
    case 'revenue':
      return <RevenueVisual />
    default:
      return null
  }
}
