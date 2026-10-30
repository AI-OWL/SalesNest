'use client'

import { CheckCircle2, AlertTriangle } from 'lucide-react'
import { REP_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
import { useRepCoach, type BoardEntry } from '@/features/leaderboard/TeamLeaderboardSplit'
import { cn } from '@/lib/utils'

const A_COLOR = 'var(--blue)'
const B_COLOR = '#8b5cf6'

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0] ?? '').join('').toUpperCase() || 'U'
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name
const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

/** null = no data (no scored session yet), shown as a dash rather than a fake 0%. */
type Metric = { key: string; label: string; a: number | null; b: number | null; format: (v: number) => string }

function metrics(a: BoardEntry, b: BoardEntry): Metric[] {
  const score = (v: number) => (v >= 0 ? v : null)
  return [
    { key: 'xp', label: 'Training XP', a: a.score, b: b.score, format: (v) => v.toLocaleString() },
    { key: 'sess', label: 'Scored sessions', a: a.sessions, b: b.sessions, format: (v) => v.toLocaleString() },
    { key: 'avg', label: 'Average score', a: score(a.avgScore), b: score(b.avgScore), format: (v) => `${v}%` },
    { key: 'best', label: 'Best score', a: score(a.bestScore), b: score(b.bestScore), format: (v) => `${v}%` },
    { key: 'streak', label: 'Current streak', a: a.streak, b: b.streak, format: (v) => plural(v, 'day') },
  ]
}

const leaderOf = (m: Metric): 'a' | 'b' | null => {
  const a = m.a ?? -1
  const b = m.b ?? -1
  return a > b ? 'a' : b > a ? 'b' : null
}

/** What a manager needs first: who is ahead, and whether it comes from doing more practice or scoring better. */
function takeaway(a: BoardEntry, b: BoardEntry): string {
  const an = firstName(a.name)
  const bn = firstName(b.name)
  if (a.sessions === 0 && b.sessions === 0) return `Neither ${an} nor ${bn} has scored practice in this period yet.`
  if (b.sessions === 0) return `${an} has ${plural(a.sessions, 'scored session')} this period; ${bn} has not practiced yet.`
  if (a.sessions === 0) return `${bn} has ${plural(b.sessions, 'scored session')} this period; ${an} has not practiced yet.`

  const parts: string[] = []
  if (a.sessions !== b.sessions) {
    const more = a.sessions > b.sessions ? [an, a.sessions, b.sessions] : [bn, b.sessions, a.sessions]
    parts.push(`${more[0]} practiced more (${more[1]} vs ${more[2]} sessions)`)
  }
  if (a.avgScore >= 0 && b.avgScore >= 0 && a.avgScore !== b.avgScore) {
    const better = a.avgScore > b.avgScore ? [an, a.avgScore, b.avgScore] : [bn, b.avgScore, a.avgScore]
    parts.push(`${better[0]} scores higher on average (${better[1]}% vs ${better[2]}%)`)
  }
  if (!parts.length) return `${an} and ${bn} are level on practice volume and average score.`
  return `${parts.join(', while ')}.`
}

export function CompareRepsBody({ a, b }: { a: BoardEntry; b: BoardEntry }) {
  const rows = metrics(a, b)
  const aWins = rows.filter((m) => leaderOf(m) === 'a').length
  const bWins = rows.filter((m) => leaderOf(m) === 'b').length
  const ahead = aWins > bWins ? 'a' : bWins > aWins ? 'b' : null

  return (
    <div className="space-y-5">
      <section>
        <div className="grid gap-3 sm:grid-cols-2">
          <RepHeader entry={a} color={A_COLOR} wins={aWins} total={rows.length} ahead={ahead === 'a'} />
          <RepHeader entry={b} color={B_COLOR} wins={bWins} total={rows.length} ahead={ahead === 'b'} />
        </div>
        <p className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">{takeaway(a, b)}</p>
      </section>

      <section>
        <div className="overflow-hidden rounded-[14px] border border-[color:var(--line2)]">
          <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            <span>Metric</span>
            <NameCell name={a.name} color={A_COLOR} />
            <NameCell name={b.name} color={B_COLOR} />
          </div>
          <ul className="divide-y divide-[color:var(--line2)]">
            {rows.map((m) => (
              <MetricRow key={m.key} metric={m} />
            ))}
          </ul>
        </div>
      </section>

      <section>
        <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Coaching notes</h3>
        <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">From each rep&apos;s recent scored sessions.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <CoachColumn entry={a} color={A_COLOR} />
          <CoachColumn entry={b} color={B_COLOR} />
        </div>
      </section>
    </div>
  )
}

function RepHeader({
  entry,
  color,
  wins,
  total,
  ahead,
}: {
  entry: BoardEntry
  color: string
  wins: number
  total: number
  ahead: boolean
}) {
  return (
    <div className="flex items-center gap-3 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3.5">
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full text-sn-sm font-bold text-white"
        style={{ backgroundColor: color }}
      >
        {initials(entry.name)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sn-base font-semibold text-[color:var(--t1)]">{entry.name}</p>
          {ahead ? (
            <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Ahead
            </span>
          ) : null}
        </div>
        <p className="text-sn-xs text-[color:var(--t3)]">
          Rank #{entry.rank} · leads {wins} of {total}
        </p>
      </div>
      <div className="text-right">
        <p className="text-sn-lg font-bold tabular-nums text-[color:var(--t1)]">{entry.score.toLocaleString()}</p>
        <p className="text-[11px] text-[color:var(--t3)]">XP</p>
      </div>
    </div>
  )
}

function NameCell({ name, color }: { name: string; color: string }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 normal-case tracking-normal">
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      <span className="truncate text-sn-xs font-semibold text-[color:var(--t2)]">{firstName(name)}</span>
    </span>
  )
}

function MetricRow({ metric }: { metric: Metric }) {
  const lead = leaderOf(metric)
  const cell = (v: number | null, side: 'a' | 'b') => (
    <span
      className={cn(
        'text-sn-sm tabular-nums',
        lead === side ? 'font-semibold text-[color:var(--t1)]' : 'text-[color:var(--t3)]',
      )}
    >
      {v == null ? '—' : metric.format(v)}
    </span>
  )
  return (
    <li className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 px-4 py-3">
      <span className="text-sn-sm text-[color:var(--t2)]">{metric.label}</span>
      {cell(metric.a, 'a')}
      {cell(metric.b, 'b')}
    </li>
  )
}

function CoachColumn({ entry, color }: { entry: BoardEntry; color: string }) {
  const { insight, failed, retry } = useRepCoach(entry.user_id)
  const well = insight?.doing_well.slice(0, 2) ?? []
  const work = insight?.needs_work?.slice(0, 2) ?? []

  return (
    <div className="rounded-[14px] border border-[color:var(--line2)] p-4">
      <p className="flex items-center gap-2 text-sn-sm font-semibold text-[color:var(--t1)]">
        <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden />
        {entry.name}
      </p>
      {!insight && !failed ? (
        <div className="mt-3 space-y-2" aria-busy>
          <span className="sr-only">Loading coaching notes</span>
          <div className="h-3.5 w-11/12 rounded sn-skeleton" />
          <div className="h-3.5 w-9/12 rounded sn-skeleton" />
          <div className="h-3.5 w-10/12 rounded sn-skeleton" />
        </div>
      ) : null}
      {failed ? (
        <p className="mt-3 text-sn-sm text-[color:var(--t2)]">
          Notes did not load.{' '}
          <button type="button" className="font-medium text-[color:var(--blue)] hover:underline" onClick={retry}>
            Retry
          </button>
        </p>
      ) : null}
      {insight && !well.length && !work.length ? (
        <p className="mt-3 text-sn-sm text-[color:var(--t3)]">No scored practice yet, so there is nothing to report.</p>
      ) : null}
      {well.length ? <NoteList icon={CheckCircle2} shell={REP_KPI_ICON_SHELL.emerald} title="Doing well" items={well} /> : null}
      {work.length ? <NoteList icon={AlertTriangle} shell={REP_KPI_ICON_SHELL.amber} title="Needs work" items={work} /> : null}
    </div>
  )
}

function NoteList({
  icon: Icon,
  shell,
  title,
  items,
}: {
  icon: typeof CheckCircle2
  shell: string
  title: string
  items: string[]
}) {
  return (
    <div className="mt-3">
      <p className="flex items-center gap-1.5 text-sn-xs font-semibold text-[color:var(--t2)]">
        <span className={cn('flex size-5 items-center justify-center rounded-md', shell)}>
          <Icon className="size-3" aria-hidden />
        </span>
        {title}
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {items.map((item) => (
          <li key={item} className="text-sn-sm leading-relaxed text-[color:var(--t1)]/90">
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}
