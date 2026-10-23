'use client'

import { useId, useMemo } from 'react'
import type { PainPointColor, PainPointVisualId } from './painPointsItems'
import { PAIN_POINT_COLORS } from './painPointsItems'

type Props = {
  visual: PainPointVisualId
  accent: string
  color: PainPointColor
}

const CARD =
  'rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'

export function PainPointVisual({ visual, accent, color }: Props) {
  const soft = PAIN_POINT_COLORS[color].soft

  switch (visual) {
    case 'training':
      return <TrainingVisual accent={accent} soft={soft} />
    case 'visibility':
      return <VisibilityVisual accent={accent} soft={soft} />
    case 'coaching':
      return <CoachingVisual accent={accent} soft={soft} />
    case 'revenue':
      return <RevenueVisual accent={accent} soft={soft} />
    default:
      return null
  }
}

function TrainingVisual({ accent, soft }: { accent: string; soft: string }) {
  const reps = [
    { name: 'Jordan Lee', role: 'Enterprise AE', tag: 'ROI-first', outcome: 'Strong close rate' },
    { name: 'Priya Shah', role: 'Mid-market', tag: 'Story-led', outcome: 'Longer cycles' },
    { name: 'Marcus Chen', role: 'SMB', tag: 'Feature dump', outcome: 'Discount heavy' },
    { name: 'Mia Park', role: 'Enterprise AE', tag: 'Consultative', outcome: 'Highest win rate' },
  ]

  return (
    <div className={CARD}>
      <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
        Same playbook · four deliveries
      </p>
      <div className="grid grid-cols-2 gap-3">
        {reps.map((rep) => (
          <div
            key={rep.name}
            className="flex min-h-[108px] flex-col rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5"
          >
            <p className="text-[13px] font-semibold text-[color:var(--text,#0f172a)]">{rep.name}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{rep.role}</p>
            <span
              className="mt-2.5 inline-flex w-fit rounded-md px-2 py-0.5 text-[10px] font-semibold"
              style={{ background: soft, color: accent }}
            >
              {rep.tag}
            </span>
            <p className="mt-auto pt-2 text-[11px] text-slate-500">{rep.outcome}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function VisibilityVisual({ accent, soft }: { accent: string; soft: string }) {
  const bars = [
    { day: 'Mon', heard: 72 },
    { day: 'Tue', heard: 45 },
    { day: 'Wed', heard: 18 },
    { day: 'Thu', heard: 61 },
    { day: 'Fri', heard: 34 },
    { day: 'Sat', heard: 8 },
    { day: 'Sun', heard: 12 },
  ]

  return (
    <div className={CARD}>
      <div className="mb-5 flex items-end justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
          Pipeline days reviewed
        </p>
        <p className="text-[13px] font-semibold tabular-nums" style={{ color: accent }}>
          38% heard
        </p>
      </div>
      <div className="flex h-36 items-end gap-2.5 sm:gap-3">
        {bars.map((b) => (
          <div key={b.day} className="flex flex-1 flex-col items-center gap-2">
            <div className="relative flex h-28 w-full items-end justify-center">
              <div
                className="w-full max-w-[28px] rounded-t-md"
                style={{
                  height: `${b.heard}%`,
                  background: `linear-gradient(180deg, ${accent} 0%, ${soft} 100%)`,
                  opacity: b.heard < 40 ? 0.45 : 1,
                }}
              />
            </div>
            <span className="text-[10px] font-medium text-slate-500">{b.day}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CoachingVisual({ accent, soft }: { accent: string; soft: string }) {
  const uid = useId().replace(/:/g, '')
  const cx = 160
  const cy = 130
  const r = 78
  const reps = useMemo(
    () =>
      [
        { name: 'Alex', coached: true, angle: -90 },
        { name: 'Sam', coached: true, angle: -30 },
        { name: 'Riley', coached: false, angle: 30 },
        { name: 'Jordan', coached: false, angle: 90 },
        { name: 'Casey', coached: false, angle: 150 },
        { name: 'Morgan', coached: false, angle: 210 },
      ].map((rep) => {
        const rad = (rep.angle * Math.PI) / 180
        return {
          ...rep,
          x: cx + r * Math.cos(rad),
          y: cy + r * Math.sin(rad),
        }
      }),
    [],
  )

  return (
    <div className={CARD}>
      <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
        Coaching reach this week
      </p>
      <svg viewBox="0 0 320 260" className="mx-auto h-auto w-full max-w-[320px]" aria-hidden>
        <defs>
          <marker id={`${uid}-arrow`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill={accent} />
          </marker>
        </defs>
        {reps.map((rep) => (
          <line
            key={`line-${rep.name}`}
            x1={cx}
            y1={cy}
            x2={rep.x}
            y2={rep.y}
            stroke={accent}
            strokeWidth={rep.coached ? 2 : 1.5}
            strokeDasharray={rep.coached ? undefined : '4 4'}
            strokeOpacity={rep.coached ? 0.85 : 0.35}
            markerEnd={rep.coached ? `url(#${uid}-arrow)` : undefined}
          />
        ))}
        <circle cx={cx} cy={cy} r={28} fill={soft} stroke={accent} strokeWidth={2} />
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          fill="#0f172a"
          style={{ fontSize: 12, fontWeight: 700 }}
        >
          You
        </text>
        {reps.map((rep) => (
          <g key={rep.name}>
            <circle
              cx={rep.x}
              cy={rep.y}
              r={20}
              fill={rep.coached ? soft : '#f8fafc'}
              stroke={rep.coached ? accent : '#e2e8f0'}
              strokeWidth={1.5}
            />
            <text
              x={rep.x}
              y={rep.y + 4}
              textAnchor="middle"
              style={{
                fontSize: 9,
                fontWeight: 600,
                fill: rep.coached ? accent : '#64748b',
              }}
            >
              {rep.name}
            </text>
          </g>
        ))}
      </svg>
    </div>
  )
}

function RevenueVisual({ accent, soft }: { accent: string; soft: string }) {
  const bubbles = [
    { who: 'Prospect', text: 'We already have a vendor locked for Q4…' },
    { who: 'Rep', text: 'Totally fair — what would make switching even worth a look?' },
    { who: 'Prospect', text: 'Honestly? Nothing. We’re fine.' },
  ]

  return (
    <div className={CARD}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
          Live discovery call
        </p>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em]"
          style={{ background: soft, color: accent }}
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: accent }} />
          Live
        </span>
      </div>
      <div className="space-y-2.5">
        {bubbles.map((b, i) => {
          const isRep = b.who === 'Rep'
          return (
            <div
              key={`${b.who}-${i}`}
              className={`flex ${isRep ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-snug ${
                  isRep
                    ? 'rounded-br-md text-white'
                    : 'rounded-bl-md border border-slate-200 bg-slate-50 text-[color:var(--text,#0f172a)]'
                }`}
                style={isRep ? { background: accent } : undefined}
              >
                <p
                  className={`mb-1 text-[10px] font-semibold uppercase tracking-wide ${
                    isRep ? 'text-white/80' : 'text-slate-500'
                  }`}
                >
                  {b.who}
                </p>
                {b.text}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
