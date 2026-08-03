'use client'

import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, Clock, ListChecks, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { humanizeDisplayText } from '@/lib/copy/humanize'
import { HATCH_COMMAND_SOLID_TILE_CLASS } from '@/components/hatch/hatchUiTokens'
import type { Session } from '@/lib/types/sessions'
import { getScoreColor } from './scoreColor'

const SKILL_ORDER: { key: keyof Session['skills']; label: string }[] = [
  { key: 'pitchFlow', label: 'Pitch flow' },
  { key: 'objections', label: 'Objections' },
  { key: 'discovery', label: 'Discovery' },
  { key: 'closing', label: 'Closing' },
  { key: 'competitor', label: 'Competitor' },
]

const flatInsightCard =
  'rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]/40 p-4 transition-colors hover:border-[color:color-mix(in_oklab\,var(--blue)_22%\,var(--line2))] hover:bg-[color:var(--s3)]/70'

function SkillBar({ score, animate }: { score: number; animate: boolean }) {
  const [w, setW] = useState(0)
  const pending = score <= 0
  const color = pending ? undefined : getScoreColor(score)

  useEffect(() => {
    if (pending) {
      setW(0)
      return
    }
    if (!animate) {
      setW(score)
      return
    }
    setW(0)
    const t = requestAnimationFrame(() => setW(score))
    return () => cancelAnimationFrame(t)
  }, [score, animate, pending])

  if (pending) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div
          className="flex h-2 min-w-0 flex-1 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s4)]/50 px-1"
          title="Scores appear when the session is complete"
        >
          <span className="h-1 w-10 rounded-full bg-[color:var(--line2)]" />
        </div>
        <span className="w-[4.5rem] shrink-0 text-right text-[11px] font-semibold tabular-nums text-[color:var(--t3)]">
          Pending
        </span>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="h-2 min-w-0 flex-1 rounded-full bg-[color:var(--s4)]/80">
        <motion.div
          className="h-2 rounded-full"
          style={{ backgroundColor: color }}
          initial={false}
          animate={{ width: `${w}%` }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <span className="w-9 shrink-0 text-right text-xs font-bold tabular-nums" style={{ color }}>
        {score}
      </span>
    </div>
  )
}

function AnalysisColumn({
  title,
  subtitle,
  highlight,
  accent,
  icon,
  children }: {
  title: string
  subtitle: string
  highlight?: boolean
  /** Primary column , blue rail consistent with SalesNest chrome */
  accent?: 'brand' | 'none'
  icon?: 'skills' | 'coach' | 'moments'
  children: ReactNode
}) {
  const Icon = icon === 'skills' ? ListChecks : icon === 'coach' ? MessageSquare : Clock

  return (
    <div
      className={cn(
        HATCH_COMMAND_SOLID_TILE_CLASS,
        'rounded-xl border-[color:var(--line2)] bg-[color:var(--s2)] p-5 dark:border-[color:var(--line2)]',
        highlight && 'ring-1 ring-[color:color-mix(in_oklab\,var(--blue)_22%\,transparent)]',
        accent === 'brand' &&
          'border-[color:color-mix(in_oklab\,var(--blue)_18%\,var(--line2))] shadow-sm ring-1 ring-[color:color-mix(in_oklab\,var(--blue)_12%\,transparent)]',
      )}
    >
      <div className="mb-3 flex items-start gap-3">
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
            accent === 'brand'
              ? 'border-[color:color-mix(in_oklab\,var(--blue)_28%\,var(--line2))] bg-[color:var(--bt)] text-[color:var(--blue)]'
              : highlight
                ? 'border-[color:color-mix(in_oklab\,var(--blue)_22%\,var(--line2))] bg-[color:var(--bt)] text-[color:var(--blue)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s3)]/50 text-[color:var(--t3)]',
          )}
          aria-hidden
        >
          <Icon className="h-4 w-4" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              'text-[10px] font-bold uppercase tracking-[0.2em]',
              accent === 'brand' || highlight ? 'text-[color:var(--blue)]' : 'text-[color:var(--t3)]',
            )}
          >
            {title}
          </p>
          <p className="mt-1.5 text-[11px] leading-snug text-[color:var(--t3)]">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  )
}

export function ExpandedSession({ session, animateBars }: { session: Session; animateBars: boolean }) {
  const insights = session.aiInsights.slice(0, 3)
  const moments = session.keyMoments.slice(0, 4)
  const moreInsights = session.aiInsights.length > 3
  const inFlight = session.status === 'in_progress'
  const highlightCoaching = !inFlight && insights.length > 0

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="bg-[color:var(--bg)]"
    >
      <div className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {inFlight ? (
          <div className="mb-6 max-w-2xl rounded-lg border border-[color:color-mix(in_oklab\,var(--blue)_22%\,var(--line2))] bg-[color:var(--bt)] px-3.5 py-2.5">
            <p className="text-xs leading-relaxed text-[color:var(--t2)]">
              <span className="font-semibold text-[color:var(--blue)]">In progress.</span>{' '}
              Skill scores and coaching will finalize when the rep completes the simulation.
            </p>
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-3 lg:gap-6">
          <AnalysisColumn
            title="Skill scores"
            subtitle="Five-dimension rubric , where this rep is strongest vs developing."
            accent="brand"
            icon="skills"
          >
            <div className="space-y-2">
              {SKILL_ORDER.map(({ key, label }) => (
                <div
                  key={key}
                  className="flex items-center gap-3 rounded-lg border border-transparent px-2 py-2 transition-colors hover:border-[color:var(--line)] hover:bg-[color:var(--s3)]/40"
                >
                  <span className="w-[92px] shrink-0 text-[12px] font-medium leading-tight text-[color:var(--t1)]">
                    {label}
                  </span>
                  <SkillBar score={session.skills[key]} animate={animateBars} />
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-col gap-2 border-t border-[color:var(--line)] pt-5 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-lg border-[color:var(--line2)] bg-transparent text-xs font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]/60"
                asChild
              >
                <Link href={`/sessions/${session.id}`}>Replay session</Link>
              </Button>
              <Button
                size="sm"
                className="h-9 rounded-lg border-0 bg-[color:var(--blue)] text-xs font-semibold text-white shadow-sm hover:opacity-95"
                asChild
              >
                <Link href="/training" className="inline-flex items-center gap-1.5">
                  Assign follow-up module
                  <ArrowRight className="h-3.5 w-3.5 opacity-90" aria-hidden />
                </Link>
              </Button>
            </div>
          </AnalysisColumn>

          <AnalysisColumn
            title="Hatch coaching notes"
            subtitle="Prioritized takeaways , reinforce wins, then tighten one behavior."
            highlight={highlightCoaching}
            icon="coach"
          >
            <div className="space-y-3">
              {insights.map((ins) => (
                <div key={ins.id} className={flatInsightCard}>
                  <p
                    className={cn(
                      'text-[10px] font-bold uppercase tracking-[0.16em]',
                      ins.type === 'strength' ? 'text-[color:var(--blue)]' : 'text-[color:var(--a)]',
                    )}
                  >
                    {ins.type === 'strength' ? 'Strength ✓' : 'Coaching note ⚠'}
                  </p>
                  <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--t1)]">{humanizeDisplayText(ins.text)}</p>
                </div>
              ))}
            </div>
            {moreInsights ? (
              <Button
                variant="ghost"
                size="sm"
                className="mt-3 h-8 px-0 text-xs font-semibold text-[color:var(--blue)] hover:text-[color:var(--blue-h)]"
                asChild
              >
                <Link href={`/sessions/${session.id}`}>See all insights →</Link>
              </Button>
            ) : null}
          </AnalysisColumn>

          <AnalysisColumn title="Key moments" subtitle="Timestamped beats , coaching anchors for your next 1:1." icon="moments">
            <ul className="divide-y divide-[color:var(--line)]">
              {moments.map((m) => (
                <li
                  key={m.id}
                  className="flex gap-3 py-3.5 first:pt-0 last:pb-0 transition-colors hover:bg-[color:var(--s3)]/35 sm:rounded-md sm:px-1"
                >
                  <span
                    className={cn(
                      'mt-0.5 h-fit shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                      m.type === 'strength'
                        ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                        : 'bg-[color:var(--at)] text-[color:var(--t1)]',
                    )}
                  >
                    {m.type === 'strength' ? 'Strength' : 'Improve'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-relaxed text-[color:var(--t1)]">{humanizeDisplayText(m.text)}</p>
                  </div>
                  <span className="shrink-0 pt-0.5 text-[11px] font-medium tabular-nums text-[color:var(--t3)]">
                    {m.timestamp}
                  </span>
                </li>
              ))}
            </ul>
          </AnalysisColumn>
        </div>
      </div>
    </motion.div>
  )
}
