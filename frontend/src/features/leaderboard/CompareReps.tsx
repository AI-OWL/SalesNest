'use client'

import { useId } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Trophy } from 'lucide-react'
import type { BoardEntry } from '@/features/leaderboard/TeamLeaderboardSplit'
import { cn } from '@/lib/utils'

export type CompareCaps = { maxXp: number; maxSess: number; maxStreak: number; maxEff: number }

const A_COLOR = 'var(--blue)'
const B_COLOR = '#8b5cf6'

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0] ?? '').join('').toUpperCase() || 'U'
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name
const perSession = (e: BoardEntry) => (e.sessions > 0 ? Math.round(e.score / e.sessions) : 0)
const pct = (v: number, cap: number) => (cap > 0 ? Math.round(Math.min(100, (v / cap) * 100)) : 0)

type Metric = { key: string; label: string; short: string; a: number; b: number; format: (v: number) => string; scale: (v: number) => number }

function metrics(a: BoardEntry, b: BoardEntry, caps: CompareCaps): Metric[] {
  const score = (v: number) => Math.max(0, v)
  return [
    { key: 'sess', label: 'Sessions', short: 'Volume', a: a.sessions, b: b.sessions, format: String, scale: (v) => pct(v, caps.maxSess) },
    { key: 'avg', label: 'Average score', short: 'Avg', a: score(a.avgScore), b: score(b.avgScore), format: (v) => `${v}%`, scale: (v) => Math.min(100, v) },
    { key: 'best', label: 'Best score', short: 'Peak', a: score(a.bestScore), b: score(b.bestScore), format: (v) => `${v}%`, scale: (v) => Math.min(100, v) },
    { key: 'xp', label: 'Training XP', short: 'XP', a: a.score, b: b.score, format: (v) => v.toLocaleString(), scale: (v) => pct(v, caps.maxXp) },
    { key: 'streak', label: 'Streak', short: 'Streak', a: a.streak, b: b.streak, format: (v) => `${v}d`, scale: (v) => pct(v, caps.maxStreak) },
    { key: 'eff', label: 'XP per session', short: 'Per session', a: perSession(a), b: perSession(b), format: (v) => v.toLocaleString(), scale: (v) => pct(v, caps.maxEff) },
  ]
}

/** Two reps head to head: who they are, the overall shape, then every metric with its leader marked. */
export function CompareRepsBody({ a, b, caps }: { a: BoardEntry; b: BoardEntry; caps: CompareCaps }) {
  const rows = metrics(a, b, caps)
  const aWins = rows.filter((m) => m.a > m.b).length
  const bWins = rows.filter((m) => m.b > m.a).length

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Person entry={a} color={A_COLOR} wins={aWins} total={rows.length} />
        <span className="rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--t3)]">
          vs
        </span>
        <Person entry={b} color={B_COLOR} wins={bWins} total={rows.length} align="right" />
      </div>

      <div className="grid gap-5 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)]">
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
          <Radar rows={rows} />
          <div className="mt-2 flex items-center justify-center gap-4 text-sn-xs text-[color:var(--t2)]">
            <Legend color={A_COLOR} label={firstName(a.name)} />
            <Legend color={B_COLOR} label={firstName(b.name)} />
          </div>
        </div>

        <ul className="divide-y divide-[color:var(--line2)] rounded-[14px] border border-[color:var(--line2)]">
          {rows.map((m) => (
            <MetricRow key={m.key} metric={m} />
          ))}
        </ul>
      </div>

      <p className="text-sn-xs text-[color:var(--t3)]">
        Scores use a 0 to 100 scale. Sessions, XP, and streak are scaled to the best on the board this period.
      </p>
    </div>
  )
}

function Person({
  entry,
  color,
  wins,
  total,
  align = 'left',
}: {
  entry: BoardEntry
  color: string
  wins: number
  total: number
  align?: 'left' | 'right'
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3', align === 'right' && 'flex-row-reverse text-right')}>
      <span
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-sn-sm font-bold text-white"
        style={{ backgroundColor: color }}
      >
        {initials(entry.name)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sn-base font-semibold tracking-[-0.01em] text-[color:var(--t1)]">{entry.name}</p>
        <p className="text-sn-xs text-[color:var(--t2)]">
          #{entry.rank} · {entry.score.toLocaleString()} XP
        </p>
        <p className={cn('mt-0.5 inline-flex items-center gap-1 text-sn-xs font-medium', wins > total / 2 ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)]')}>
          {wins > total / 2 ? <Trophy className="size-3" style={{ color }} aria-hidden /> : null}
          Leads {wins} of {total}
        </p>
      </div>
    </div>
  )
}

function MetricRow({ metric }: { metric: Metric }) {
  const reduceMotion = useReducedMotion()
  const aLead = metric.a > metric.b
  const bLead = metric.b > metric.a
  const bar = (value: number, color: string, side: 'left' | 'right') => (
    <div className={cn('flex h-1.5 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]', side === 'left' && 'justify-end')}>
      <motion.div
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
        initial={reduceMotion ? false : { width: 0 }}
        animate={{ width: `${metric.scale(value)}%` }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  )
  return (
    <li className="px-4 py-3">
      <div className="flex items-baseline justify-between gap-3 text-sn-sm">
        <span className={cn('tabular-nums', aLead ? 'font-semibold' : 'text-[color:var(--t2)]')} style={aLead ? { color: A_COLOR } : undefined}>
          {metric.format(metric.a)}
        </span>
        <span className="text-sn-xs font-medium text-[color:var(--t3)]">{metric.label}</span>
        <span className={cn('tabular-nums', bLead ? 'font-semibold' : 'text-[color:var(--t2)]')} style={bLead ? { color: B_COLOR } : undefined}>
          {metric.format(metric.b)}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        {bar(metric.a, A_COLOR, 'left')}
        <span className="h-3 w-px bg-[color:var(--line)]" aria-hidden />
        {bar(metric.b, B_COLOR, 'right')}
      </div>
    </li>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      <span className="max-w-[8rem] truncate">{label}</span>
    </span>
  )
}

function Radar({ rows }: { rows: Metric[] }) {
  const id = useId().replace(/:/g, '')
  const size = 228
  const c = size / 2
  const R = 78
  const n = rows.length
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2
  const pt = (i: number, r: number) => ({ x: c + r * Math.cos(angle(i)), y: c + r * Math.sin(angle(i)) })
  const poly = (values: number[]) =>
    values
      .map((v, i) => {
        const p = pt(i, R * Math.max(0.04, Math.min(1, v / 100)))
        return `${p.x},${p.y}`
      })
      .join(' ')

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto block w-full max-w-[228px]" role="img" aria-label="Skill shape comparison">
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={A_COLOR} stopOpacity="0.28" />
          <stop offset="100%" stopColor={A_COLOR} stopOpacity="0.08" />
        </linearGradient>
      </defs>
      {[25, 50, 75, 100].map((r) => (
        <polygon
          key={r}
          points={rows.map((_, i) => { const p = pt(i, (R * r) / 100); return `${p.x},${p.y}` }).join(' ')}
          fill="none"
          stroke="var(--line2)"
        />
      ))}
      {rows.map((_, i) => {
        const p = pt(i, R)
        return <line key={i} x1={c} y1={c} x2={p.x} y2={p.y} stroke="var(--line2)" />
      })}
      <polygon points={poly(rows.map((m) => m.scale(m.b)))} fill={B_COLOR} fillOpacity="0.12" stroke={B_COLOR} strokeWidth="1.75" strokeLinejoin="round" />
      <polygon points={poly(rows.map((m) => m.scale(m.a)))} fill={`url(#${id}a)`} stroke={A_COLOR} strokeWidth="2" strokeLinejoin="round" />
      {rows.map((m, i) => {
        const p = pt(i, R + 20)
        const anchor = p.x < c - 4 ? 'end' : p.x > c + 4 ? 'start' : 'middle'
        return (
          <text key={m.key} x={p.x} y={p.y + 3} textAnchor={anchor} fontSize="9" fontWeight="600" fill="var(--t3)">
            {m.short}
          </text>
        )
      })}
    </svg>
  )
}
