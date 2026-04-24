'use client'

import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, Clock, ListChecks, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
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
  'rounded-lg border border-border/70 bg-muted/25 p-4 transition-colors hover:border-emerald-500/25 dark:border-white/[0.08] dark:bg-white/[0.05] dark:hover:border-emerald-400/25'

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
          className="flex h-2 min-w-0 flex-1 items-center justify-center rounded-full border border-emerald-500/20 bg-emerald-950/20 px-1 dark:border-emerald-400/25 dark:bg-emerald-950/35"
          title="Scores appear when the session is complete"
        >
          <span className="h-1 w-10 rounded-full bg-emerald-400/35 dark:bg-emerald-400/30" />
        </div>
        <span className="w-[4.5rem] shrink-0 text-right text-[11px] font-semibold tabular-nums text-emerald-600/90 dark:text-emerald-400/95">
          Pending
        </span>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="h-2 min-w-0 flex-1 rounded-full bg-muted/60 dark:bg-white/[0.08]">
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
  children,
}: {
  title: string
  subtitle: string
  highlight?: boolean
  /** Primary user focus — emerald rail + header tint (skills / next step). */
  accent?: 'emerald' | 'none'
  icon?: 'skills' | 'coach' | 'moments'
  children: ReactNode
}) {
  const Icon = icon === 'skills' ? ListChecks : icon === 'coach' ? Sparkles : Clock

  return (
    <div
      className={cn(
        HATCH_COMMAND_SOLID_TILE_CLASS,
        'rounded-xl p-5',
        highlight && 'ring-1 ring-emerald-500/30 dark:ring-emerald-400/25',
        accent === 'emerald' && 'border-emerald-500/25 shadow-sm ring-1 ring-emerald-500/15 dark:border-emerald-500/20 dark:ring-emerald-400/12',
      )}
    >
      <div className="mb-3 flex items-start gap-3">
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
            accent === 'emerald'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-400'
              : highlight
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-border/70 bg-muted/40 text-muted-foreground dark:border-white/[0.1] dark:bg-white/[0.06]',
          )}
          aria-hidden
        >
          <Icon className="h-4 w-4" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              'text-[10px] font-bold uppercase tracking-[0.2em]',
              accent === 'emerald'
                ? 'text-emerald-700 dark:text-emerald-400'
                : highlight
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-muted-foreground',
            )}
          >
            {title}
          </p>
          <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{subtitle}</p>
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
      className="border-b border-border/50 bg-[var(--bg-page)]"
    >
      <div className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {inFlight ? (
          <div className="mb-6 max-w-2xl rounded-lg border border-emerald-500/35 bg-emerald-950/30 px-3.5 py-2.5 dark:border-emerald-400/30 dark:bg-emerald-950/40">
            <p className="text-xs leading-relaxed text-slate-200">
              <span className="font-semibold text-emerald-400">In progress.</span>{' '}
              Skill scores and coaching will finalize when the rep completes the simulation.
            </p>
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-3 lg:gap-6">
          <AnalysisColumn
            title="Skill scores"
            subtitle="Five-dimension rubric — where this rep is strongest vs developing."
            accent="emerald"
            icon="skills"
          >
            <div className="space-y-2">
              {SKILL_ORDER.map(({ key, label }) => (
                <div
                  key={key}
                  className="flex items-center gap-3 rounded-lg border border-transparent px-2 py-2 transition-colors hover:border-border/50 hover:bg-muted/30 dark:hover:border-white/[0.06] dark:hover:bg-white/[0.04]"
                >
                  <span className="w-[92px] shrink-0 text-[12px] font-medium leading-tight text-foreground/90">
                    {label}
                  </span>
                  <SkillBar score={session.skills[key]} animate={animateBars} />
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-col gap-2 border-t border-border/60 pt-5 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                variant="outline"
                size="sm"
                className="h-9 rounded-lg border-border/80 bg-transparent text-xs font-semibold hover:bg-muted/50 dark:border-white/[0.12] dark:hover:bg-white/[0.06]"
                asChild
              >
                <Link href={`/sessions/${session.id}`}>Replay session</Link>
              </Button>
              <Button
                size="sm"
                className="h-9 rounded-lg text-xs font-semibold shadow-sm"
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
            title="AI coaching notes"
            subtitle="Prioritized takeaways — reinforce wins, then tighten one behavior."
            highlight={highlightCoaching}
            icon="coach"
          >
            <div className="space-y-3">
              {insights.map((ins) => (
                <div key={ins.id} className={flatInsightCard}>
                  <p
                    className={cn(
                      'text-[10px] font-bold uppercase tracking-[0.16em]',
                      ins.type === 'strength'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-800 dark:text-amber-400',
                    )}
                  >
                    {ins.type === 'strength' ? 'Strength ✓' : 'Coaching note ⚠'}
                  </p>
                  <p className="mt-2 text-[13px] leading-relaxed text-foreground/90">{ins.text}</p>
                </div>
              ))}
            </div>
            {moreInsights ? (
              <Button variant="ghost" size="sm" className="mt-3 h-8 px-0 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300" asChild>
                <Link href={`/sessions/${session.id}`}>See all insights →</Link>
              </Button>
            ) : null}
          </AnalysisColumn>

          <AnalysisColumn title="Key moments" subtitle="Timestamped beats — coaching anchors for your next 1:1." icon="moments">
            <ul className="divide-y divide-border/60">
              {moments.map((m) => (
                <li
                  key={m.id}
                  className="flex gap-3 py-3.5 first:pt-0 last:pb-0 transition-colors hover:bg-muted/20 sm:rounded-md sm:px-1 dark:hover:bg-white/[0.03]"
                >
                  <span
                    className={cn(
                      'mt-0.5 h-fit shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                      m.type === 'strength'
                        ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-500/20 text-amber-900 dark:text-amber-300',
                    )}
                  >
                    {m.type === 'strength' ? 'Strength' : 'Improve'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-relaxed text-foreground/90">{m.text}</p>
                  </div>
                  <span className="shrink-0 pt-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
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
