'use client'

import dynamic from 'next/dynamic'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Session, SessionStatus } from '@/lib/types/sessions'
import { ScoreRing } from './ScoreRing'
import { TrendSparkline } from './TrendSparkline'
import { formatSessionWhen } from './sessionDates'
import { getScoreColor } from './scoreColor'

/** Framer-motion + expanded coaching UI load only when a row is opened. */
const ExpandedSession = dynamic(
  () => import('./ExpandedSession').then((m) => ({ default: m.ExpandedSession })),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[120px] items-center justify-center bg-[color:var(--s2)]/80 px-6 py-8">
        <p className="text-xs text-muted-foreground">Loading session details…</p>
      </div>
    ),
  },
)

function statusMeta(status: SessionStatus): { label: string; className: string } {
  switch (status) {
    case 'completed':
      return {
        label: 'Completed',
        className:
          'border border-[color:var(--line2)] bg-[color:var(--bt)] text-[color:var(--blue)]',
      }
    case 'in_progress':
      return {
        label: 'In progress',
        className:
          'border border-[color:color-mix(in_oklab\,var(--blue)_22%\,var(--line2))] bg-[color:color-mix(in_oklab\,var(--blue)_08%\,var(--s3))] text-[color:var(--t1)]',
      }
    case 'needs_review':
      return {
        label: 'Needs review',
        className:
          'border border-[color:var(--line2)] bg-[color:var(--at)] text-[color:var(--t1)]',
      }
    default:
      return {
        label: status,
        className: 'border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t3)]',
      }
  }
}

export function SessionRow({
  session,
  isExpanded,
  onToggle,
}: {
  session: Session
  isExpanded: boolean
  onToggle: () => void
}) {
  const score = session.score
  const hasScore = score > 0
  const scoreColor = hasScore ? getScoreColor(score) : undefined
  const delta = session.scoreDelta
  const status = statusMeta(session.status)
  const repBg = `${session.rep.avatarColor}18`

  return (
    <>
      <tr
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onToggle()
          }
        }}
        className={cn(
          'cursor-pointer transition-colors',
          'min-h-[56px] hover:bg-[color:var(--s3)]/60',
          isExpanded && 'bg-[color:var(--s3)]/40',
        )}
      >
        <td className="px-5 py-3.5 align-middle sm:px-6" style={{ width: '40%' }}>
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ring-1 ring-[color:var(--line2)]"
              style={{ backgroundColor: repBg, color: session.rep.avatarColor }}
            >
              {session.rep.initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-snug tracking-tight text-foreground">
                {session.rep.name}
              </p>
              <p className="mt-0.5 truncate text-[11.5px] leading-snug text-muted-foreground">
                {session.moduleTitle}
              </p>
            </div>
          </div>
        </td>
        <td className="px-4 py-3.5 align-middle sm:px-5">
          <div className="flex items-center gap-2.5">
            <ScoreRing score={score} size={36} />
            <div className="flex min-h-[34px] flex-col justify-center gap-0.5">
              <span
                className={cn(
                  'text-sm font-bold tabular-nums leading-none',
                  !hasScore && 'text-muted-foreground',
                )}
                style={hasScore ? { color: scoreColor } : undefined}
              >
                {hasScore ? score : '—'}
              </span>
              {hasScore && delta !== 0 ? (
                <span
                  className={cn(
                    'text-[10px] font-semibold tabular-nums',
                    delta > 0 ? 'text-[color:var(--blue)]' : 'text-[color:var(--a)]',
                  )}
                >
                  {delta > 0 ? `+${delta}` : delta} pts
                </span>
              ) : session.status === 'in_progress' && !hasScore ? (
                <span className="text-[10px] font-medium text-muted-foreground">Not scored</span>
              ) : null}
            </div>
          </div>
        </td>
        <td className="px-4 py-3.5 align-middle text-[13px] tabular-nums text-muted-foreground sm:px-5">
          {session.durationMins > 0 ? `${session.durationMins}m` : '—'}
        </td>
        <td className="px-4 py-3.5 align-middle sm:px-5">
          <TrendSparkline values={session.trendData} latestScore={score > 0 ? score : 0} />
        </td>
        <td className="px-4 py-3.5 align-middle text-[13px] text-muted-foreground sm:px-5">
          {formatSessionWhen(session.completedAt)}
        </td>
        <td className="w-[104px] px-4 py-3.5 align-middle sm:px-5">
          <div className="flex items-center justify-end gap-1.5">
            <span
              className={cn(
                'rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em]',
                status.className,
              )}
            >
              {status.label}
            </span>
            <ChevronDown
              className={cn('h-4 w-4 shrink-0 text-muted-foreground/80 transition-transform', isExpanded && 'rotate-180')}
              aria-hidden
            />
          </div>
        </td>
      </tr>
      {isExpanded ? (
        <tr className="bg-[color:var(--s2)]/90">
          <td colSpan={6} className="p-0">
            <ExpandedSession session={session} animateBars />
          </td>
        </tr>
      ) : null}
    </>
  )
}
