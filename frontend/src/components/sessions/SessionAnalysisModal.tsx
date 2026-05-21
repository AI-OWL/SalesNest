'use client'

import Link from 'next/link'
import { ArrowRight, Sparkles } from 'lucide-react'
import type { Session } from '@/lib/types/sessions'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { getScoreColor } from './scoreColor'
import { formatSessionWhen } from './sessionDates'

const SKILL_LABELS: { key: keyof Session['skills']; label: string }[] = [
  { key: 'pitchFlow', label: 'Pitch' },
  { key: 'objections', label: 'Objections' },
  { key: 'discovery', label: 'Discovery' },
  { key: 'closing', label: 'Close' },
  { key: 'competitor', label: 'Competitor' },
]

type SessionAnalysisModalProps = {
  session: Session
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SessionAnalysisModal({ session, open, onOpenChange }: SessionAnalysisModalProps) {
  const hasScore = session.score > 0
  const scoreColor = hasScore ? getScoreColor(session.score) : undefined
  const topInsights = session.aiInsights.slice(0, 3)
  const repBg = `${session.rep.avatarColor}22`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton
        overlayClassName="bg-black/50 backdrop-blur-sm"
        style={{ width: 'min(92vw, 480px)', maxWidth: 'none' }}
        className="max-h-[min(90dvh,720px)] gap-0 overflow-y-auto rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-2xl"
      >
        <DialogHeader className="space-y-3 border-b border-[color:var(--line)] px-5 pb-4 pt-5 text-left">
          <div className="flex items-start gap-3">
            <div
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ring-1 ring-[color:var(--line2)]"
              style={{ backgroundColor: repBg, color: session.rep.avatarColor }}
            >
              {session.rep.initials}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <DialogTitle className="text-[17px] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--t1)]">
                {session.rep.name}
              </DialogTitle>
              <DialogDescription asChild>
                <p className="text-[13px] leading-snug text-[color:var(--t2)]">{session.moduleTitle}</p>
              </DialogDescription>
            </div>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[12px] text-[color:var(--t3)]">
            <span>
              <span className="font-medium text-[color:var(--t2)]">When:</span> {formatSessionWhen(session.completedAt)}
            </span>
            <span>
              <span className="font-medium text-[color:var(--t2)]">Duration:</span>{' '}
              {session.durationMins > 0 ? `${session.durationMins}m` : '—'}
            </span>
          </div>
        </DialogHeader>

        <div className="space-y-5 px-5 py-5">
          <section>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--blue)]">Overall</p>
            <div className="mt-2 flex items-end gap-2">
              <span
                className="text-[34px] font-semibold tabular-nums leading-none tracking-[-0.04em]"
                style={hasScore ? { color: scoreColor } : { color: 'var(--t3)' }}
              >
                {hasScore ? session.score : '—'}
              </span>
              {hasScore && session.scoreDelta !== 0 ? (
                <span
                  className={cn(
                    'pb-1 text-[12px] font-semibold tabular-nums',
                    session.scoreDelta > 0 ? 'text-[color:var(--blue)]' : 'text-[color:var(--a)]',
                  )}
                >
                  {session.scoreDelta > 0 ? '+' : ''}
                  {session.scoreDelta} pts vs prior
                </span>
              ) : !hasScore ? (
                <span className="pb-1 text-[12px] text-[color:var(--t3)]">Not scored yet</span>
              ) : null}
            </div>
          </section>

          <section>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--t3)]">Skill snapshot</p>
            <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
              {SKILL_LABELS.map(({ key, label }) => {
                const v = session.skills[key]
                const active = v > 0
                return (
                  <li
                    key={key}
                    className="min-w-0 overflow-hidden rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] px-2.5 py-2 text-center"
                  >
                    <p className="text-[10px] font-medium uppercase tracking-wide text-[color:var(--t3)]">{label}</p>
                    <p
                      className={cn('mt-1 text-[15px] font-semibold tabular-nums', !active && 'text-[color:var(--t3)]')}
                      style={active ? { color: getScoreColor(v) } : undefined}
                    >
                      {active ? v : '—'}
                    </p>
                  </li>
                )
              })}
            </ul>
          </section>

          {topInsights.length > 0 ? (
            <section>
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[color:var(--t3)]">
                <Sparkles className="size-3 text-[color:var(--blue)]" aria-hidden />
                Coaching focus
              </p>
              <ul className="mt-2 space-y-2">
                {topInsights.map((ins) => (
                  <li
                    key={ins.id}
                    className={cn(
                      'min-w-0 overflow-hidden rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed text-[color:var(--t1)]',
                      ins.type === 'strength'
                        ? 'border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_08%,var(--s2))]'
                        : 'border-[color:color-mix(in_oklab,var(--a)_30%,var(--line2))] bg-[color:color-mix(in_oklab,var(--a)_10%,var(--s2))]',
                    )}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wide text-[color:var(--t3)]">
                      {ins.type === 'strength' ? 'Strength' : 'Improve'}
                    </span>
                    <p className="mt-1">{ins.text}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : session.status === 'in_progress' ? (
            <p className="rounded-lg border border-[color:color-mix(in_oklab,var(--blue)_22%,var(--line2))] bg-[color:var(--bt)] px-3 py-2.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
              Session in progress — full Hatch analysis lands when the rep finishes the run.
            </p>
          ) : null}

          <div className="flex flex-col gap-2 border-t border-[color:var(--line)] pt-4 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-xl border-[color:var(--line2)] bg-transparent text-[12px] font-semibold text-[color:var(--t1)]"
              onClick={() => onOpenChange(false)}
              type="button"
            >
              Close
            </Button>
            <Button size="sm" className="h-9 rounded-xl bg-[color:var(--blue)] text-[12px] font-semibold text-white" asChild>
              <Link href={`/sessions/${session.id}`} className="inline-flex items-center gap-1.5">
                Full session
                <ArrowRight className="size-3.5 opacity-90" aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
